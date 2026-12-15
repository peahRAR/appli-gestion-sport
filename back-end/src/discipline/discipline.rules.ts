// Règles du système de croix (désistements tardifs / absences non prévenues).
// Tout est volontairement codé en dur : mêmes règles pour tout le monde,
// appliquées uniquement par l'algorithme (aucune annulation manuelle).
// Ces fonctions sont pures (aucun accès base) pour être testées à part.

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const DISCIPLINE_RULES = {
  /** Plus aucune inscription/désinscription dans les X minutes avant le cours. */
  registrationLockMinutes: 90,
  /** Une désinscription moins de X heures avant le cours donne une croix. */
  lateCancelHours: 6,
  /** Pas de croix si l'on a été promu depuis la liste d'attente moins de X heures avant le cours. */
  promotionExemptHours: 5,
  /** Une croix compte pendant X jours (fenêtre glissante). */
  strikeWindowDays: 21,
  /** Nombre de croix déclenchant la pénalité. */
  strikesForPenalty: 3,
  /** Durée de la pénalité, à partir de la croix qui la déclenche. */
  penaltyDays: 28,
  /** Durée de conservation des cours passés (pour pouvoir signaler une absence). */
  pastCourseRetentionDays: 7,
} as const;

export type StrikeType = 'late_cancel' | 'no_show';
export const STRIKE_TYPES: StrikeType[] = ['late_cancel', 'no_show'];
export type DisciplineEventType = StrikeType | 'penalty_end';

export function isRegistrationLocked(courseStart: Date, now: Date): boolean {
  return now.getTime() >= courseStart.getTime() - DISCIPLINE_RULES.registrationLockMinutes * MINUTE;
}

export function isLateCancel(courseStart: Date, now: Date): boolean {
  return courseStart.getTime() - now.getTime() < DISCIPLINE_RULES.lateCancelHours * HOUR;
}

export function isPromotionExempt(courseStart: Date, promotedAt: Date | null | undefined): boolean {
  if (!promotedAt) return false;
  return courseStart.getTime() - promotedAt.getTime() < DISCIPLINE_RULES.promotionExemptHours * HOUR;
}

/** Une désinscription d'un participant à ce moment-là donne-t-elle une croix ? */
export function cancellationGivesStrike(courseStart: Date, now: Date, promotedAt?: Date | null): boolean {
  return isLateCancel(courseStart, now) && !isPromotionExempt(courseStart, promotedAt);
}

export interface DisciplineUserState {
  penalty_until: Date | null;
  blocked_until: Date | null;
  strikes_reset_at: Date | null;
}

export interface StrikeRecord {
  createdAt: Date;
}

export interface DisciplineStatus {
  /** Croix qui comptent encore (dans la fenêtre et depuis la dernière remise à zéro). */
  activeStrikes: StrikeRecord[];
  isPenalized: boolean;
  penaltyUntil: Date | null;
  isBlocked: boolean;
  blockedUntil: Date | null;
}

const after = (d: Date | null | undefined, ref: Date) => !!d && d.getTime() > ref.getTime();

/**
 * Date à partir de laquelle les croix comptent : la dernière remise à zéro,
 * ou la fin d'une pénalité déjà échue mais pas encore traitée par le cron.
 */
function resetPoint(user: DisciplineUserState, now: Date): Date | null {
  const candidates = [user.strikes_reset_at];
  if (user.penalty_until && user.penalty_until.getTime() <= now.getTime()) {
    candidates.push(user.penalty_until);
  }
  const valid = candidates.filter((d): d is Date => !!d);
  if (valid.length === 0) return null;
  return new Date(Math.max(...valid.map(d => d.getTime())));
}

export function computeStatus<S extends StrikeRecord>(
  user: DisciplineUserState,
  strikes: S[],
  now: Date,
): Omit<DisciplineStatus, 'activeStrikes'> & { activeStrikes: S[] } {
  const isPenalized = after(user.penalty_until, now);
  const reset = resetPoint(user, now);
  const windowStart = now.getTime() - DISCIPLINE_RULES.strikeWindowDays * DAY;

  const activeStrikes = strikes
    .filter(s => !reset || s.createdAt.getTime() > reset.getTime())
    // Pendant la pénalité, toutes les croix depuis la remise à zéro restent
    // affichées (elles seront effacées ensemble à la fin de la pénalité).
    .filter(s => isPenalized || s.createdAt.getTime() > windowStart)
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

  return {
    activeStrikes,
    isPenalized,
    penaltyUntil: isPenalized ? user.penalty_until : null,
    isBlocked: after(user.blocked_until, now),
    blockedUntil: after(user.blocked_until, now) ? user.blocked_until : null,
  };
}

/** Date d'expiration d'une croix (hors pénalité, où elles tombent à la fin de celle-ci). */
export function strikeExpiresAt(strike: StrikeRecord): Date {
  return new Date(strike.createdAt.getTime() + DISCIPLINE_RULES.strikeWindowDays * DAY);
}

export type StrikeConsequence =
  | { kind: 'none'; strikesAfter: number }
  | { kind: 'penalty'; strikesAfter: number; penaltyUntil: Date }
  | { kind: 'blocked'; strikesAfter: number; blockedUntil: Date };

/**
 * Conséquence d'une nouvelle croix, à partir de l'état AVANT cette croix.
 * - déjà pénalisé → compte bloqué jusqu'à la fin de la pénalité ;
 * - sinon, 3e croix active → pénalité de 4 semaines à partir de maintenant.
 */
export function consequenceOfNewStrike(statusBefore: DisciplineStatus, now: Date): StrikeConsequence {
  const strikesAfter = statusBefore.activeStrikes.length + 1;
  if (statusBefore.isPenalized && statusBefore.penaltyUntil) {
    return { kind: 'blocked', strikesAfter, blockedUntil: statusBefore.penaltyUntil };
  }
  if (strikesAfter >= DISCIPLINE_RULES.strikesForPenalty) {
    return {
      kind: 'penalty',
      strikesAfter,
      penaltyUntil: new Date(now.getTime() + DISCIPLINE_RULES.penaltyDays * DAY),
    };
  }
  return { kind: 'none', strikesAfter };
}

// ————— Placement sur un cours (priorité des non-pénalisés) —————

export interface SeatHolder {
  userId: string;
  penalized: boolean;
  /** Ordre d'arrivée sur le cours (participant) ou dans la file (attente). */
  since: Date;
  /** Départage stable à date égale (id de ligne). */
  tiebreak?: number;
}

/** File d'attente : les non-pénalisés d'abord, puis les pénalisés, chacun dans l'ordre d'arrivée. */
export function sortWaitlist<T extends SeatHolder>(waitlist: T[]): T[] {
  return [...waitlist].sort((a, b) => {
    if (a.penalized !== b.penalized) return a.penalized ? 1 : -1;
    const d = a.since.getTime() - b.since.getTime();
    return d !== 0 ? d : (a.tiebreak ?? 0) - (b.tiebreak ?? 0);
  });
}

export type RegistrationPlan =
  | { action: 'participant' }
  | { action: 'participant'; bumpUserId: string }
  | { action: 'waitlist' };

/**
 * Où placer une personne qui s'inscrit.
 * - Un non-pénalisé prend une place libre ; si le cours est plein, il prend
 *   la place du dernier pénalisé arrivé, qui recule en liste d'attente
 *   (sans croix).
 * - Un pénalisé ne prend une place libre que si personne n'attend.
 */
export function planRegistration(input: {
  capacity: number;
  participants: SeatHolder[];
  waitlist: SeatHolder[];
  penalized: boolean;
}): RegistrationPlan {
  const { capacity, participants, waitlist, penalized } = input;
  const freeSeats = capacity - participants.length;

  if (!penalized) {
    const nonPenalizedWaiting = waitlist.some(w => !w.penalized);
    if (freeSeats > 0 && !nonPenalizedWaiting) return { action: 'participant' };
    if (!nonPenalizedWaiting) {
      const bumpable = participants
        .filter(p => p.penalized)
        .sort((a, b) => b.since.getTime() - a.since.getTime() || (b.tiebreak ?? 0) - (a.tiebreak ?? 0));
      if (bumpable.length > 0) return { action: 'participant', bumpUserId: bumpable[0].userId };
    }
    return { action: 'waitlist' };
  }

  if (freeSeats > 0 && waitlist.length === 0) return { action: 'participant' };
  return { action: 'waitlist' };
}
