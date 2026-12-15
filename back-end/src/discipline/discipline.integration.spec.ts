/**
 * Test d'intégration du système de croix sur une VRAIE base Postgres.
 * Ignoré par défaut ; pour le lancer sur une base jetable :
 *   DISCIPLINE_IT_DB=postgres://user@host:port/db npx jest discipline.integration
 * ⚠️ La base est entièrement effacée.
 */
import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import * as path from 'path';
import { configureEncryptionKeys } from '../users/utils/encryption.util';
import { User } from '../users/entities/users.entity';
import { Event } from '../events/events.entity';
import { ListsMember } from '../lists-members/lists-member.entity';
import { CourseWaitlist } from '../lists-members/course-waitlist.entity';
import { DisciplineEvent } from './discipline-event.entity';
import { DisciplineService } from './discipline.service';
import { ListsMembersService } from '../lists-members/lists-members.service';
import { DisciplineStrikes1797292800000 } from '../migrations/1797292800000-DisciplineStrikes';

const DB_URL = process.env.DISCIPLINE_IT_DB;
const describeIfDb = DB_URL ? describe : describe.skip;

const H = 3600 * 1000;
const D = 24 * H;

describeIfDb('Système de croix — intégration Postgres', () => {
  let ds: DataSource;
  let discipline: DisciplineService;
  let lists: ListsMembersService;
  let n = 0;

  beforeAll(async () => {
    configureEncryptionKeys({ generalKey: 'k1', emailKey: 'k2', salt: 'salt' } as any);
    ds = new DataSource({
      type: 'postgres',
      url: DB_URL,
      entities: [path.join(__dirname, '..', '**', '*.entity.{ts,js}')],
      synchronize: false,
      dropSchema: true,
    });
    await ds.initialize();
    await ds.synchronize();

    // La migration doit pouvoir être annulée puis rejouée sur ce schéma.
    const qr = ds.createQueryRunner();
    const migration = new DisciplineStrikes1797292800000();
    await migration.down(qr);
    await migration.up(qr);
    await qr.release();

    discipline = new DisciplineService(ds);
    lists = new ListsMembersService(
      ds.getRepository(ListsMember),
      { touchLastCourseRegistration: async () => undefined } as any,
      {} as any,
      ds,
      { notifyUser: async () => undefined } as any,
      discipline,
    );
  }, 60000);

  afterAll(async () => {
    await ds?.destroy();
  });

  const newUser = async (extra: Partial<User> = {}) => {
    n++;
    return ds.getRepository(User).save(ds.getRepository(User).create({
      email: `u${n}@test.fr`, firstname: `Prénom${n}`, name: `Nom${n}`, password: 'x',
      birthday: '1990-01-01', gender: true, isActive: true, ...extra,
    }));
  };
  const newEvent = async (startsInMs: number, places = 2) =>
    ds.getRepository(Event).save(ds.getRepository(Event).create({
      date_event: new Date(Date.now() + startsInMs), duration: '01:30:00',
      places, totalPlaces: places, name_event: 'MMA', coach: 'Coach',
    }));
  const join = (e: Event, u: User) => lists.update(e.id, u.id, { isParticipant: true }, { id: u.id, role: 0 });
  const leave = (e: Event, u: User) => lists.update(e.id, u.id, { isParticipant: false }, { id: u.id, role: 0 });
  const strikesOf = (u: User) => ds.getRepository(DisciplineEvent).count({ where: { userId: u.id, type: 'late_cancel' } });
  const fresh = (u: User) => ds.getRepository(User).findOneByOrFail({ id: u.id });
  const giveStrikes = async (u: User, count: number) => {
    for (let i = 0; i < count; i++) {
      await ds.getRepository(DisciplineEvent).save({ type: 'late_cancel', userId: u.id, createdAt: new Date(Date.now() - (i + 1) * D) });
    }
  };

  it('inscription, liste d\'attente, croix tardive et exemption du promu', async () => {
    const [a, b, c] = [await newUser(), await newUser(), await newUser()];
    const e = await newEvent(3 * H, 2);
    expect((await join(e, a)).isParticipant).toBe(true);
    expect((await join(e, b)).isParticipant).toBe(true);
    const cRes = await join(e, c);
    expect(cRes).toMatchObject({ isParticipant: false, waitlistPosition: 1, places: 0 });

    expect((await lists.previewCancellation(e.id, a.id)).wouldStrike).toBe(true);
    await leave(e, a); // à 3 h du cours → croix
    expect(await strikesOf(a)).toBe(1);
    expect((await lists.findOne(e.id, c.id)).isParticipant).toBe(true); // c promu

    // c a été promu à 3 h du cours (< 5 h) → exempté
    expect((await lists.previewCancellation(e.id, c.id)).wouldStrike).toBe(false);
    await leave(e, c);
    expect(await strikesOf(c)).toBe(0);
  });

  it('pas de croix en se désinscrivant 6 h avant, ni en quittant la liste d\'attente', async () => {
    const [a, b] = [await newUser(), await newUser()];
    const early = await newEvent(7 * H, 1);
    await join(early, a);
    await leave(early, a);
    expect(await strikesOf(a)).toBe(0);

    const late = await newEvent(2 * H, 1);
    await join(late, a);
    await join(late, b); // en attente
    await leave(late, b);
    expect(await strikesOf(b)).toBe(0);
  });

  it('verrou des 90 minutes (sauf admin qui agit pour quelqu\'un d\'autre)', async () => {
    const [a, admin] = [await newUser(), await newUser({ role: 1 })];
    const e = await newEvent(60 * 60 * 1000);
    await expect(join(e, a)).rejects.toBeInstanceOf(BadRequestException);
    const res = await lists.update(e.id, a.id, { isParticipant: true }, { id: admin.id, role: 1 });
    expect(res.isParticipant).toBe(true);
    // et l'admin qui désinscrit quelqu'un ne lui donne pas de croix
    await lists.update(e.id, a.id, { isParticipant: false }, { id: admin.id, role: 1 });
    expect(await strikesOf(a)).toBe(0);
  });

  it('3e croix → pénalité ; le pénalisé recule au profit des non-pénalisés', async () => {
    const p = await newUser();
    await giveStrikes(p, 2);
    const e0 = await newEvent(3 * H, 5);
    await join(e0, p);
    await leave(e0, p);
    const afterPenalty = await fresh(p);
    expect(afterPenalty.penalty_until).not.toBeNull();
    expect(afterPenalty.penalty_until!.getTime()).toBeGreaterThan(Date.now() + 27 * D);

    const [x, y, z] = [await newUser(), await newUser(), await newUser()];
    const e = await newEvent(2 * D, 2);
    expect((await join(e, p)).isParticipant).toBe(true); // place libre → il la prend
    expect((await join(e, x)).isParticipant).toBe(true); // complet
    const yRes = await join(e, y); // non-pénalisé : prend la place de p
    expect(yRes.isParticipant).toBe(true);
    expect(await lists.findOne(e.id, p.id)).toMatchObject({ isParticipant: false, waitlistPosition: 1 });
    expect(await strikesOf(p)).toBe(3); // aucune croix pour la rétrogradation

    const zRes = await join(e, z); // non-pénalisé en attente : passe devant p
    expect(zRes.waitlistPosition).toBe(1);
    expect((await lists.findOne(e.id, p.id)).waitlistPosition).toBe(2);
    expect((await lists.findWaitlist(e.id)).map(w => w.id)).toEqual([z.id, p.id]);
  });

  it('récidive pendant la pénalité → compte bloqué, retiré des cours à venir', async () => {
    const p = await newUser();
    await ds.getRepository(User).update(p.id, { penalty_until: new Date(Date.now() + 10 * D) });
    const later = await newEvent(3 * D, 1);
    await join(later, p);
    const other = await newUser();
    const laterWait = await newEvent(4 * D, 1);
    await join(laterWait, other);
    await join(laterWait, p); // en attente

    const e = await newEvent(3 * H, 3);
    await join(e, p);
    expect((await lists.previewCancellation(e.id, p.id)).consequence?.kind).toBe('blocked');
    await leave(e, p);

    const blocked = await fresh(p);
    expect(blocked.blocked_until?.getTime()).toBe(blocked.penalty_until?.getTime());
    expect((await lists.findOne(later.id, p.id)).isParticipant).toBe(false);
    expect((await lists.findOne(laterWait.id, p.id)).waitlistPosition).toBeNull();
    await expect(join(await newEvent(5 * D), p)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('absence non prévenue : une seule fois, seulement pour un inscrit, après le début', async () => {
    const [x, y, boss] = [await newUser(), await newUser(), await newUser({ role: 2 })];
    const future = await newEvent(3 * D);
    await join(future, x);
    await expect(lists.markNoShow(future.id, x.id, boss.id)).rejects.toBeInstanceOf(BadRequestException);

    const past = await newEvent(-2 * H);
    await ds.getRepository(ListsMember).save({ eventId: past.id, userId: x.id, isParticipant: true });
    await expect(lists.markNoShow(past.id, y.id, boss.id)).rejects.toBeInstanceOf(BadRequestException);
    expect((await lists.markNoShow(past.id, x.id, boss.id)).kind).toBe('none');
    await expect(lists.markNoShow(past.id, x.id, boss.id)).rejects.toBeInstanceOf(ConflictException);

    const recent = await lists.listRecentCoursesForAbsence();
    const course = recent.find(c => c.id === past.id)!;
    expect(course.participants).toEqual([expect.objectContaining({ id: x.id, markedAbsent: true })]);
  });

  it('fin de pénalité : croix remises à zéro, blocage levé, entrée au journal', async () => {
    const p = await newUser();
    await giveStrikes(p, 3);
    const ended = new Date(Date.now() - H);
    await ds.getRepository(User).update(p.id, { penalty_until: ended, blocked_until: ended });

    expect(await discipline.endExpiredPenalties()).toBeGreaterThanOrEqual(1);
    const after = await fresh(p);
    expect(after.penalty_until).toBeNull();
    expect(after.blocked_until).toBeNull();
    expect((await discipline.getReport(p.id)).activeStrikes).toBe(0);

    const { entries } = await discipline.listLogs({ type: 'penalty_end' });
    expect(entries.find(e => e.user?.id === p.id)?.user).toMatchObject({ firstname: expect.stringMatching(/^Prénom/) });
  });
});
