import { isOpenForMembers } from '../events/publication';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, EntityManager, MoreThan, Between } from 'typeorm';
import { ListsMember } from './lists-member.entity';
import { CourseWaitlist } from './course-waitlist.entity';
import { CreateListsMemberDto } from './dto/create-lists-member.dto';
import { UpdateListsMemberDto } from './dto/update-lists-member.dto';
import { EventsService } from 'src/events/events.service';
import { UsersService } from '../users/services/users.service';
import { Event } from 'src/events/events.entity';
import { PushNotificationsService } from 'src/push-notifications/push-notifications.service';
import { User } from '../users/entities/users.entity';
import { DisciplineService } from '../discipline/discipline.service';
import { DisciplineEvent } from '../discipline/discipline-event.entity';
import {
  DISCIPLINE_RULES,
  SeatHolder,
  cancellationGivesStrike,
  consequenceOfNewStrike,
  isRegistrationLocked,
  planRegistration,
  sortWaitlist,
} from '../discipline/discipline.rules';
import { isAdminRole } from '../common/utils/roles';

const formatParis = (d: Date | null) =>
  d ? d.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', year: 'numeric' }) : '';

export type UpdateListsMemberResult = {
  isParticipant: boolean;
  waitlistPosition: number | null;
  places: number;
};

@Injectable()
export class ListsMembersService {
  constructor(
    @InjectRepository(ListsMember)
    private readonly listsMemberRepository: Repository<ListsMember>,
    @Inject(forwardRef(() => UsersService))
    private readonly usersService: UsersService,
    @Inject(forwardRef(() => EventsService))
    private readonly eventsService: EventsService,
    private readonly dataSource: DataSource, // Injection de DataSource
    private readonly pushNotificationsService: PushNotificationsService,
    private readonly disciplineService: DisciplineService,
  ) { }

  async create(createListsMemberDto: CreateListsMemberDto): Promise<ListsMember> {
    const newListsMember = this.listsMemberRepository.create(createListsMemberDto);
    return this.listsMemberRepository.save(newListsMember);
  }

  async findAll(): Promise<ListsMember[]> {
    return this.listsMemberRepository.find();
  }

  async findAllByIdEvent(eventId): Promise<ListsMember[]> {
    return this.listsMemberRepository.find({ where: { eventId } });
  }

  async findAllByIdUser(userId): Promise<ListsMember[]> {
    return this.listsMemberRepository.find({ where: { userId } });
  }

  async findParticipants(eventId: number, includeAdminFields = false): Promise<any[]> {
    try {
      // Pas de relations 'user.licenses'/'user.licenses.federation' dans
      // cette même requête : jointes ici, en cartésien avec ce `select`
      // partiel, les alias SQL générés par TypeORM (tronqués, pas hashés,
      // ex. `license` vs la relation `licenses`) peuvent entrer en collision
      // — sans ORDER BY, l'ordre des lignes Postgres n'est pas garanti
      // stable, donc une collision fait gagner tantôt la bonne valeur,
      // tantôt celle d'une autre ligne (vu en prod : `avatar` parfois faux,
      // corrigé en rechargeant la page). D'où le chargement des licences en
      // requête séparée via attachLicenseFlags.
      const participants = await this.listsMemberRepository.find({
        where: { eventId, isParticipant: true },
        relations: ['user'],
        select: {
          user: {
            id: true,
            license: true,
            date_end_pay: true,
            avatar: true,
            firstname: true,
            name: true,
            grade: true,
            formation: true,
          }
        }
      });

      // Selected user fields are already decrypted by the @EncryptedColumn transformer.
      const users = participants.map(({ user }) => user);
      const withFlags = await this.usersService.attachLicenseFlags(users);
      if (includeAdminFields) return withFlags;
      // Un simple membre ne voit que nom, photo et grade des autres
      // participants : ni numéro de licence, ni situation de paiement.
      return withFlags.map(({ license, date_end_pay, hasLicense, ...rest }) => rest);

    } catch (error) {
      console.error('Error finding participants:', error);
      throw new Error('Failed to find participants');
    }
  }

  async findWaitlist(eventId: number): Promise<any[]> {
    const em = this.dataSource.manager;
    const ordered = await this.orderedWaitlist(em, eventId, new Date());
    if (ordered.length === 0) return [];
    const users = await em.find(User, {
      where: { id: In(ordered.map(w => w.userId)) },
      select: ['id', 'firstname', 'name', 'avatar', 'grade', 'formation'],
    });
    const byId = new Map(users.map(u => [u.id, u]));
    return ordered
      .filter(w => byId.has(w.userId))
      .map((w, index) => ({ ...byId.get(w.userId), waitlistPosition: index + 1 }));
  }

  async findOne(eventId: number, userId: string): Promise<any> {
    const em = this.dataSource.manager;
    const now = new Date();
    const listsMember = await this.listsMemberRepository.findOne({
      where: { eventId, userId },
    });
    const waitlistPosition = await this.getWaitlistPosition(em, eventId, userId, now);
    const event = await em.findOne(Event, { where: { id: eventId }, select: ['id', 'date_event'] });
    const registrationLocked = event ? isRegistrationLocked(new Date(event.date_event), now) : true;
    if (!listsMember) {
      return { waitlistPosition, registrationLocked };
    }
    return { ...listsMember, waitlistPosition, registrationLocked };
  }

  /**
   * Ce qui se passerait si la personne se désinscrivait maintenant : sert à
   * afficher l'avertissement « tu vas prendre une croix » avant de confirmer.
   */
  async previewCancellation(eventId: number, userId: string) {
    const em = this.dataSource.manager;
    const now = new Date();
    const event = await em.findOne(Event, { where: { id: eventId } });
    if (!event) throw new NotFoundException('Cours introuvable');
    const start = new Date(event.date_event);
    const member = await em.findOne(ListsMember, { where: { eventId, userId } });
    const locked = isRegistrationLocked(start, now);
    const wouldStrike = !locked && !!member?.isParticipant
      && cancellationGivesStrike(start, now, member.promoted_at);

    const status = await this.disciplineService.getStatus(em, userId, now);
    const consequence = wouldStrike ? consequenceOfNewStrike(status, now) : null;
    return {
      registrationLocked: locked,
      wouldStrike,
      strikesBefore: status.activeStrikes.length,
      strikesForPenalty: DISCIPLINE_RULES.strikesForPenalty,
      consequence,
    };
  }

  async update(
    eventId: number,
    userId: string,
    updateListsMemberDto: UpdateListsMemberDto,
    actor?: { id: string; role?: number },
  ): Promise<UpdateListsMemberResult> {
    const now = new Date();
    // Un admin qui gère l'inscription de quelqu'un d'autre n'est soumis ni
    // au verrou des 90 min, ni aux croix.
    const actingForSomeoneElse = !!actor && actor.id !== userId && isAdminRole(actor.role);

    const { promotedUserIds, blockedUserId, result } = await this.dataSource.transaction(async em => {
      // Verrou sur l'événement : sérialise les inscriptions, désinscriptions et
      // promotions de la file pour ce cours, pour éviter de dépasser les places.
      const event = await em.findOne(Event, {
        where: { id: eventId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!event) {
        throw new NotFoundException(`Cours introuvable`);
      }
      const start = new Date(event.date_event);

      if (!actingForSomeoneElse && isRegistrationLocked(start, now)) {
        throw new BadRequestException(
          `Les inscriptions et désinscriptions sont fermées ${DISCIPLINE_RULES.registrationLockMinutes} minutes avant le début du cours.`,
        );
      }

      const existingMember = await em.findOne(ListsMember, { where: { eventId, userId } });
      let promotedUserIds: string[] = [];
      let blockedUserId: string | null = null;

      if (updateListsMemberDto.isParticipant) {
        const alreadyWaiting = await em.findOne(CourseWaitlist, { where: { eventId, userId } });
        if (!existingMember?.isParticipant && !alreadyWaiting) {
          if (!actingForSomeoneElse && !isOpenForMembers(event, now)) {
            throw new ForbiddenException(`Ce cours n'est pas encore ouvert aux inscriptions.`);
          }
          const status = await this.disciplineService.getStatus(em, userId, now);
          if (status.isBlocked) {
            throw new ForbiddenException(
              `Ton compte est bloqué jusqu'au ${formatParis(status.blockedUntil)} : tu ne peux plus t'inscrire aux cours d'ici là.`,
            );
          }

          const participants = await this.participantSeats(em, eventId, now);
          const waitlist = await this.orderedWaitlist(em, eventId, now);
          const plan = planRegistration({
            capacity: event.totalPlaces,
            participants,
            waitlist,
            penalized: status.isPenalized,
          });

          if (plan.action === 'participant') {
            if ('bumpUserId' in plan) {
              await this.bumpToWaitlist(em, eventId, plan.bumpUserId, participants);
            }
            await this.setParticipant(em, eventId, userId, existingMember, now, null);
            this.usersService.touchLastCourseRegistration(userId).catch(() => {});
          } else {
            await em.save(em.create(CourseWaitlist, { eventId, userId, queued_at: now }));
          }
        }
      } else {
        await em.delete(CourseWaitlist, { eventId, userId });
        if (!existingMember) {
          await em.save(ListsMember, { eventId, userId, isParticipant: false });
        } else if (existingMember.isParticipant) {
          const strike = !actingForSomeoneElse
            && cancellationGivesStrike(start, now, existingMember.promoted_at);
          existingMember.isParticipant = false;
          existingMember.promoted_at = null;
          await em.save(existingMember);

          if (strike) {
            const consequence = await this.disciplineService.recordStrike(em, {
              userId,
              type: 'late_cancel',
              event,
              details: { hoursBefore: Math.round(((start.getTime() - now.getTime()) / 3600000) * 10) / 10 },
            }, now);
            if (consequence.kind === 'blocked') blockedUserId = userId;
          }
          promotedUserIds = await this.promoteFromWaitlist(em, event, now);
        }
      }

      const updatedParticipantsCount = await em.count(ListsMember, {
        where: { eventId, isParticipant: true },
      });
      event.places = event.totalPlaces - updatedParticipantsCount;
      await em.save(event);

      const member = await em.findOne(ListsMember, { where: { eventId, userId } });
      const waitlistPosition = await this.getWaitlistPosition(em, eventId, userId, now);
      return {
        promotedUserIds,
        blockedUserId,
        result: {
          isParticipant: member?.isParticipant ?? false,
          waitlistPosition,
          places: event.places,
        },
      };
    });

    this.notifyPromoted(promotedUserIds);
    if (blockedUserId) await this.removeFromFutureCourses(blockedUserId, eventId);

    return result;
  }

  async applyCapacity(eventId: number, totalPlaces: number): Promise<void> {
    const promotedUserIds = await this.dataSource.transaction(async em => {
      const event = await em.findOne(Event, {
        where: { id: eventId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!event) {
        throw new Error(`Event with id ${eventId} not found`);
      }

      event.totalPlaces = totalPlaces;
      const promoted = await this.promoteFromWaitlist(em, event, new Date());

      const participants = await em.count(ListsMember, { where: { eventId, isParticipant: true } });
      event.places = totalPlaces - participants;
      await em.save(event);
      return promoted;
    });

    this.notifyPromoted(promotedUserIds);
  }

  // ————— Absences non prévenues —————

  /** Cours commencés ces derniers jours, avec leurs participants, pour signaler les absents. */
  async listRecentCoursesForAbsence(now = new Date()) {
    const em = this.dataSource.manager;
    const since = new Date(now.getTime() - DISCIPLINE_RULES.pastCourseRetentionDays * 24 * 3600 * 1000);
    const events = await em.find(Event, {
      where: { date_event: Between(since, now) },
      order: { date_event: 'DESC' },
    });
    if (events.length === 0) return [];

    const eventIds = events.map(e => e.id);
    const members = await em.find(ListsMember, {
      where: { eventId: In(eventIds), isParticipant: true },
      relations: ['user'],
      select: { id: true, eventId: true, userId: true, user: { id: true, firstname: true, name: true, avatar: true } },
    });
    const marked = await em.find(DisciplineEvent, {
      where: { eventId: In(eventIds), type: 'no_show' },
      select: ['eventId', 'userId'],
    });
    const markedKeys = new Set(marked.map(m => `${m.eventId}:${m.userId}`));

    return events.map(e => ({
      id: e.id,
      name_event: e.name_event,
      date_event: e.date_event,
      coach: e.coach,
      participants: members
        .filter(m => m.eventId === e.id && m.user)
        .map(m => ({
          id: m.user.id,
          firstname: m.user.firstname,
          name: m.user.name,
          avatar: m.user.avatar,
          markedAbsent: markedKeys.has(`${e.id}:${m.userId}`),
        }))
        .sort((a, b) => `${a.name} ${a.firstname}`.localeCompare(`${b.name} ${b.firstname}`, 'fr')),
    }));
  }

  async markNoShow(eventId: number, userId: string, actorUserId: string) {
    const now = new Date();
    const { consequence } = await this.dataSource.transaction(async em => {
      const event = await em.findOne(Event, { where: { id: eventId } });
      if (!event) throw new NotFoundException('Cours introuvable');
      if (new Date(event.date_event).getTime() > now.getTime()) {
        throw new BadRequestException('On ne peut signaler une absence qu\'une fois le cours commencé.');
      }
      const member = await em.findOne(ListsMember, { where: { eventId, userId } });
      if (!member?.isParticipant) {
        throw new BadRequestException('Cette personne n\'était pas inscrite à ce cours.');
      }
      const already = await em.findOne(DisciplineEvent, { where: { eventId, userId, type: 'no_show' } });
      if (already) {
        throw new ConflictException('Cette absence a déjà été signalée.');
      }
      const consequence = await this.disciplineService.recordStrike(em, {
        userId,
        type: 'no_show',
        event,
        actorUserId,
      }, now);
      return { consequence };
    });

    if (consequence.kind === 'blocked') await this.removeFromFutureCourses(userId);
    return consequence;
  }

  /**
   * Compte bloqué : retire la personne de tous les cours à venir (places et
   * liste d'attente), sans croix, en libérant les places pour la file.
   */
  async removeFromFutureCourses(userId: string, exceptEventId?: number): Promise<void> {
    const now = new Date();
    const em = this.dataSource.manager;
    const futureEvents = await em.find(Event, { where: { date_event: MoreThan(now) }, select: ['id'] });
    const ids = futureEvents.map(e => e.id).filter(id => id !== exceptEventId);
    if (ids.length === 0) return;

    const seats = await em.find(ListsMember, { where: { userId, eventId: In(ids), isParticipant: true } });
    const queued = await em.find(CourseWaitlist, { where: { userId, eventId: In(ids) } });
    const affected = [...new Set([...seats.map(s => s.eventId), ...queued.map(q => q.eventId)])];

    for (const eventId of affected) {
      const promoted = await this.dataSource.transaction(async tx => {
        const event = await tx.findOne(Event, { where: { id: eventId }, lock: { mode: 'pessimistic_write' } });
        if (!event) return [];
        await tx.delete(CourseWaitlist, { eventId, userId });
        await tx.update(ListsMember, { eventId, userId }, { isParticipant: false, promoted_at: null });
        const promotedIds = await this.promoteFromWaitlist(tx, event, now);
        const count = await tx.count(ListsMember, { where: { eventId, isParticipant: true } });
        event.places = event.totalPlaces - count;
        await tx.save(event);
        return promotedIds;
      });
      this.notifyPromoted(promoted);
    }
  }

  private notifyPromoted(userIds: string[]): void {
    for (const userId of userIds) {
      this.pushNotificationsService.notifyUser(userId, {
        title: 'Une place s\'est libérée',
        body: 'Bonne nouvelle, tu es inscrit au cours depuis la liste d\'attente !',
      }).catch(() => {});
    }
  }

  // ————— Placement —————

  private async participantSeats(em: EntityManager, eventId: number, now: Date): Promise<SeatHolder[]> {
    const rows = await em.find(ListsMember, { where: { eventId, isParticipant: true } });
    const penalized = await this.disciplineService.penalizedAmong(em, rows.map(r => r.userId), now);
    return rows.map(r => ({
      userId: r.userId,
      penalized: penalized.has(r.userId),
      since: r.registered_at ?? new Date(0),
      tiebreak: r.id,
    }));
  }

  private async orderedWaitlist(
    em: EntityManager,
    eventId: number,
    now: Date,
  ): Promise<(SeatHolder & { rowId: number })[]> {
    const rows = await em.find(CourseWaitlist, { where: { eventId } });
    const penalized = await this.disciplineService.penalizedAmong(em, rows.map(r => r.userId), now);
    return sortWaitlist(rows.map(r => ({
      rowId: r.id,
      userId: r.userId,
      penalized: penalized.has(r.userId),
      since: r.queued_at ?? new Date(0),
      tiebreak: r.id,
    })));
  }

  /** Un pénalisé perd sa place au profit d'un non-pénalisé : il recule en attente, sans croix. */
  private async bumpToWaitlist(
    em: EntityManager,
    eventId: number,
    bumpUserId: string,
    participants: SeatHolder[],
  ): Promise<void> {
    const seat = participants.find(p => p.userId === bumpUserId);
    await em.update(ListsMember, { eventId, userId: bumpUserId }, { isParticipant: false, promoted_at: null });
    await em.save(em.create(CourseWaitlist, {
      eventId,
      userId: bumpUserId,
      // Garde sa date d'inscription : il passe devant les pénalisés arrivés après lui.
      queued_at: seat?.since && seat.since.getTime() > 0 ? seat.since : new Date(),
    }));
  }

  private async setParticipant(
    em: EntityManager,
    eventId: number,
    userId: string,
    existingMember: ListsMember | null,
    now: Date,
    promotedAt: Date | null,
  ): Promise<void> {
    if (!existingMember) {
      await em.save(ListsMember, { eventId, userId, isParticipant: true, registered_at: now, promoted_at: promotedAt });
      return;
    }
    existingMember.isParticipant = true;
    existingMember.registered_at = now;
    existingMember.promoted_at = promotedAt;
    await em.save(existingMember);
  }

  private async promoteFromWaitlist(em: EntityManager, event: Event, now: Date): Promise<string[]> {
    const participants = await em.count(ListsMember, { where: { eventId: event.id, isParticipant: true } });
    let freePlaces = event.totalPlaces - participants;
    if (freePlaces <= 0) return [];

    const queue = await this.orderedWaitlist(em, event.id, now);
    const promotedUserIds: string[] = [];

    for (const next of queue) {
      if (freePlaces <= 0) break;
      await em.delete(CourseWaitlist, { id: next.rowId });
      const member = await em.findOne(ListsMember, { where: { eventId: event.id, userId: next.userId } });
      await this.setParticipant(em, event.id, next.userId, member, now, now);
      promotedUserIds.push(next.userId);
      freePlaces--;
    }

    return promotedUserIds;
  }

  private async getWaitlistPosition(
    em: EntityManager,
    eventId: number,
    userId: string,
    now: Date,
  ): Promise<number | null> {
    const queue = await this.orderedWaitlist(em, eventId, now);
    const index = queue.findIndex(w => w.userId === userId);
    return index === -1 ? null : index + 1;
  }

  async remove(eventId: number, userId: string): Promise<void> {
    await this.listsMemberRepository.delete({ eventId, userId });
  }

  async removeAllByUserId(userId: string): Promise<void> {
    await this.listsMemberRepository.delete({ userId });
  }

  async removeAllByEventIds(eventIds: number[]): Promise<void> {
    if (eventIds.length === 0) return;
    await this.listsMemberRepository.delete({ eventId: In(eventIds) });
  }
}
