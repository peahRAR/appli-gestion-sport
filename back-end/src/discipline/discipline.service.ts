import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager, In, LessThan, LessThanOrEqual, MoreThan, Not, IsNull } from 'typeorm';
import { User } from '../users/entities/users.entity';
import { Event } from '../events/events.entity';
import { DisciplineEvent } from './discipline-event.entity';
import {
  DISCIPLINE_RULES,
  DisciplineEventType,
  STRIKE_TYPES,
  StrikeConsequence,
  StrikeType,
  computeStatus,
  consequenceOfNewStrike,
  strikeExpiresAt,
} from './discipline.rules';

const DISCIPLINE_USER_COLUMNS: (keyof User)[] = [
  'id', 'penalty_until', 'blocked_until', 'strikes_reset_at',
];

export interface DisciplineReport {
  strikes: {
    id: number;
    type: StrikeType;
    createdAt: Date;
    eventName: string | null;
    eventDate: Date | null;
    /** null pendant une pénalité : les croix tombent à la fin de celle-ci. */
    expiresAt: Date | null;
  }[];
  activeStrikes: number;
  strikesForPenalty: number;
  isPenalized: boolean;
  penaltyUntil: Date | null;
  isBlocked: boolean;
  blockedUntil: Date | null;
}

@Injectable()
export class DisciplineService {
  private readonly logger = new Logger(DisciplineService.name);

  constructor(private readonly dataSource: DataSource) { }

  private async strikesSince(em: EntityManager, userIds: string[], since: Date | null) {
    if (userIds.length === 0) return [];
    return em.find(DisciplineEvent, {
      where: {
        userId: In(userIds),
        type: In(STRIKE_TYPES),
        ...(since ? { createdAt: MoreThan(since) } : {}),
      },
      order: { createdAt: 'ASC' },
    });
  }

  // Fenêtre la plus large utile : on filtre ensuite avec computeStatus.
  private lookback(now: Date): Date {
    const days = Math.max(DISCIPLINE_RULES.strikeWindowDays, DISCIPLINE_RULES.penaltyDays) * 2;
    return new Date(now.getTime() - days * 24 * 3600 * 1000);
  }

  async getStatus(em: EntityManager, userId: string, now: Date) {
    const user = await em.findOne(User, { where: { id: userId }, select: DISCIPLINE_USER_COLUMNS });
    if (!user) throw new NotFoundException('Utilisateur introuvable');
    const strikes = await this.strikesSince(em, [userId], this.lookback(now));
    return computeStatus(user, strikes, now);
  }

  /** Ensemble des utilisateurs actuellement pénalisés parmi `userIds`. */
  async penalizedAmong(em: EntityManager, userIds: string[], now: Date): Promise<Set<string>> {
    if (userIds.length === 0) return new Set();
    const users = await em.find(User, {
      where: { id: In(userIds), penalty_until: MoreThan(now) },
      select: ['id'],
    });
    return new Set(users.map(u => u.id));
  }

  /**
   * Inscrit une croix et en applique la conséquence (pénalité ou blocage).
   * Doit être appelée dans la transaction qui a provoqué la croix.
   */
  async recordStrike(
    em: EntityManager,
    params: {
      userId: string;
      type: StrikeType;
      event: Pick<Event, 'id' | 'name_event' | 'date_event'>;
      actorUserId?: string | null;
      details?: Record<string, any>;
    },
    now: Date,
  ): Promise<StrikeConsequence> {
    // Verrou sur l'utilisateur : deux croix simultanées ne doivent pas
    // compter chacune « 2e croix ».
    await em.findOne(User, {
      where: { id: params.userId },
      select: ['id'],
      lock: { mode: 'pessimistic_write' },
    });
    const before = await this.getStatus(em, params.userId, now);
    const consequence = consequenceOfNewStrike(before, now);

    await em.save(em.create(DisciplineEvent, {
      type: params.type,
      userId: params.userId,
      eventId: params.event.id,
      eventName: params.event.name_event,
      eventDate: params.event.date_event,
      actorUserId: params.actorUserId ?? null,
      details: {
        ...(params.details ?? {}),
        consequence: consequence.kind,
        strikesAfter: consequence.strikesAfter,
        ...(consequence.kind === 'penalty' ? { until: consequence.penaltyUntil.toISOString() } : {}),
        ...(consequence.kind === 'blocked' ? { until: consequence.blockedUntil.toISOString() } : {}),
      },
      createdAt: now,
    }));

    if (consequence.kind === 'penalty') {
      await em.update(User, { id: params.userId }, { penalty_until: consequence.penaltyUntil });
    } else if (consequence.kind === 'blocked') {
      await em.update(User, { id: params.userId }, { blocked_until: consequence.blockedUntil });
    }

    this.logger.log(`Croix ${params.type} pour ${params.userId} → ${consequence.kind}`);
    return consequence;
  }

  async getReport(userId: string, now = new Date()): Promise<DisciplineReport> {
    const em = this.dataSource.manager;
    const status = await this.getStatus(em, userId, now);
    return {
      strikes: status.activeStrikes.map(s => ({
        id: s.id,
        type: s.type as StrikeType,
        createdAt: s.createdAt,
        eventName: s.eventName,
        eventDate: s.eventDate,
        expiresAt: status.isPenalized ? null : strikeExpiresAt(s),
      })),
      activeStrikes: status.activeStrikes.length,
      strikesForPenalty: DISCIPLINE_RULES.strikesForPenalty,
      isPenalized: status.isPenalized,
      penaltyUntil: status.penaltyUntil,
      isBlocked: status.isBlocked,
      blockedUntil: status.blockedUntil,
    };
  }

  async canMarkAbsence(user: { id: string; role?: number }): Promise<boolean> {
    if (user?.role === 2) return true;
    if (!user?.id) return false;
    const row = await this.dataSource.manager.findOne(User, {
      where: { id: user.id },
      select: ['id', 'can_mark_absence'],
    });
    return !!row?.can_mark_absence;
  }

  async setAbsencePermission(userId: string, enabled: boolean): Promise<void> {
    const res = await this.dataSource.manager.update(User, { id: userId }, { can_mark_absence: enabled });
    if (!res.affected) throw new NotFoundException('Utilisateur introuvable');
  }

  /** Journal pour l'onglet d'administration, du plus récent au plus ancien. */
  async listLogs(options: { type?: DisciplineEventType; before?: number; limit?: number }) {
    const limit = Math.min(Math.max(options.limit ?? 50, 1), 200);
    const entries = await this.dataSource.manager.find(DisciplineEvent, {
      where: {
        ...(options.type ? { type: options.type } : {}),
        ...(options.before ? { id: LessThan(options.before) } : {}),
      },
      order: { id: 'DESC' },
      take: limit,
    });

    const ids = [...new Set(entries.flatMap(e => [e.userId, e.actorUserId]).filter(Boolean))] as string[];
    const users = ids.length
      ? await this.dataSource.manager.find(User, { where: { id: In(ids) }, select: ['id', 'firstname', 'name'] })
      : [];
    const byId = new Map(users.map(u => [u.id, { id: u.id, firstname: u.firstname, name: u.name }]));

    return {
      entries: entries.map(e => ({
        id: e.id,
        type: e.type,
        createdAt: e.createdAt,
        eventName: e.eventName,
        eventDate: e.eventDate,
        details: e.details,
        user: byId.get(e.userId) ?? null,
        actor: e.actorUserId ? byId.get(e.actorUserId) ?? null : null,
      })),
      nextBefore: entries.length === limit ? entries[entries.length - 1].id : null,
    };
  }

  /** Personnes actuellement pénalisées et/ou bloquées. */
  async listSanctioned(now = new Date()) {
    const users = await this.dataSource.manager.find(User, {
      where: [
        { penalty_until: MoreThan(now) },
        { blocked_until: MoreThan(now) },
      ],
      select: ['id', 'firstname', 'name', 'penalty_until', 'blocked_until'],
      order: { penalty_until: 'ASC' },
    });
    return users.map(u => ({
      id: u.id,
      firstname: u.firstname,
      name: u.name,
      penaltyUntil: u.penalty_until,
      blockedUntil: u.blocked_until && u.blocked_until > now ? u.blocked_until : null,
    }));
  }

  /**
   * Fin de pénalité : remise à zéro des croix, levée du blocage, et une
   * ligne au journal. Appelée par le cron (le calcul de statut tient déjà
   * compte d'une pénalité échue entre deux passages).
   */
  async endExpiredPenalties(now = new Date()): Promise<number> {
    const expired = await this.dataSource.manager.find(User, {
      where: { penalty_until: LessThanOrEqual(now), id: Not(IsNull()) },
      select: ['id', 'penalty_until'],
    });
    for (const user of expired) {
      await this.dataSource.transaction(async em => {
        await em.update(User, { id: user.id }, {
          strikes_reset_at: user.penalty_until,
          penalty_until: null,
          blocked_until: null,
        });
        await em.save(em.create(DisciplineEvent, {
          type: 'penalty_end',
          userId: user.id,
          details: { endedAt: user.penalty_until.toISOString() },
          createdAt: user.penalty_until,
        }));
      });
    }
    return expired.length;
  }
}
