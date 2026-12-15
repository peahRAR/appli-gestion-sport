import {
  cancellationGivesStrike,
  computeStatus,
  consequenceOfNewStrike,
  isRegistrationLocked,
  planRegistration,
  sortWaitlist,
  SeatHolder,
} from './discipline.rules';

const H = 3600 * 1000;
const D = 24 * H;
const now = new Date('2027-01-10T12:00:00Z');
const at = (offsetMs: number) => new Date(now.getTime() + offsetMs);
const noUserState = { penalty_until: null, blocked_until: null, strikes_reset_at: null };

describe('verrou des 90 minutes', () => {
  it('ouvert à 91 min du cours, fermé à 90 min et après', () => {
    expect(isRegistrationLocked(at(91 * 60 * 1000), now)).toBe(false);
    expect(isRegistrationLocked(at(90 * 60 * 1000), now)).toBe(true);
    expect(isRegistrationLocked(at(-H), now)).toBe(true);
  });
});

describe('croix de désinscription tardive', () => {
  it('pas de croix à 6 h ou plus du cours', () => {
    expect(cancellationGivesStrike(at(6 * H), now)).toBe(false);
    expect(cancellationGivesStrike(at(10 * H), now)).toBe(false);
  });

  it('croix à moins de 6 h du cours', () => {
    expect(cancellationGivesStrike(at(5.9 * H), now)).toBe(true);
    expect(cancellationGivesStrike(at(2 * H), now)).toBe(true);
  });

  it('exemption : promotion à moins de 5 h du début', () => {
    const start = at(3 * H);
    // promu 4 h avant le cours → exempté
    expect(cancellationGivesStrike(start, now, new Date(start.getTime() - 4 * H))).toBe(false);
    // promu 5 h ou plus avant → pas d'exemption
    expect(cancellationGivesStrike(start, now, new Date(start.getTime() - 5 * H))).toBe(true);
    expect(cancellationGivesStrike(start, now, new Date(start.getTime() - 30 * H))).toBe(true);
  });
});

describe('statut et croix actives', () => {
  it('une croix compte 21 jours (fenêtre glissante)', () => {
    const strikes = [{ createdAt: at(-22 * D) }, { createdAt: at(-20 * D) }, { createdAt: at(-1 * D) }];
    expect(computeStatus(noUserState, strikes, now).activeStrikes).toHaveLength(2);
  });

  it('les croix antérieures à la remise à zéro ne comptent plus', () => {
    const strikes = [{ createdAt: at(-5 * D) }, { createdAt: at(-1 * D) }];
    const status = computeStatus({ ...noUserState, strikes_reset_at: at(-3 * D) }, strikes, now);
    expect(status.activeStrikes).toHaveLength(1);
  });

  it('une pénalité échue non encore traitée par le cron vaut remise à zéro', () => {
    const strikes = [{ createdAt: at(-30 * D) }, { createdAt: at(-29 * D) }, { createdAt: at(-28.5 * D) }];
    const status = computeStatus({ ...noUserState, penalty_until: at(-1 * H) }, strikes, now);
    expect(status.isPenalized).toBe(false);
    expect(status.activeStrikes).toHaveLength(0);
  });

  it('pendant la pénalité, les croix restent affichées même au-delà de 21 jours', () => {
    const strikes = [{ createdAt: at(-25 * D) }, { createdAt: at(-24 * D) }, { createdAt: at(-23 * D) }];
    const status = computeStatus({ ...noUserState, penalty_until: at(5 * D) }, strikes, now);
    expect(status.isPenalized).toBe(true);
    expect(status.activeStrikes).toHaveLength(3);
  });

  it('blocage actif tant que blocked_until est dans le futur', () => {
    expect(computeStatus({ ...noUserState, blocked_until: at(D) }, [], now).isBlocked).toBe(true);
    expect(computeStatus({ ...noUserState, blocked_until: at(-D) }, [], now).isBlocked).toBe(false);
  });
});

describe('conséquence d\'une nouvelle croix', () => {
  const status = (n: number, penaltyUntil: Date | null = null) =>
    computeStatus(
      { ...noUserState, penalty_until: penaltyUntil },
      Array.from({ length: n }, (_, i) => ({ createdAt: at(-(i + 1) * D) })),
      now,
    );

  it('1re et 2e croix : aucune sanction', () => {
    expect(consequenceOfNewStrike(status(0), now)).toEqual({ kind: 'none', strikesAfter: 1 });
    expect(consequenceOfNewStrike(status(1), now)).toEqual({ kind: 'none', strikesAfter: 2 });
  });

  it('3e croix : pénalité de 4 semaines à partir de maintenant', () => {
    const c = consequenceOfNewStrike(status(2), now);
    expect(c.kind).toBe('penalty');
    expect(c.kind === 'penalty' && c.penaltyUntil.getTime()).toBe(now.getTime() + 28 * D);
  });

  it('croix pendant une pénalité : compte bloqué jusqu\'à la fin de la pénalité', () => {
    const end = at(10 * D);
    const c = consequenceOfNewStrike(status(3, end), now);
    expect(c).toEqual({ kind: 'blocked', strikesAfter: 4, blockedUntil: end });
  });
});

describe('placement sur un cours', () => {
  const seat = (userId: string, penalized: boolean, hoursAgo: number, tiebreak = 0): SeatHolder => ({
    userId, penalized, since: at(-hoursAgo * H), tiebreak,
  });

  it('un non-pénalisé prend une place libre', () => {
    expect(planRegistration({ capacity: 2, participants: [seat('a', false, 2)], waitlist: [], penalized: false }))
      .toEqual({ action: 'participant' });
  });

  it('cours plein sans pénalisé : liste d\'attente', () => {
    expect(planRegistration({
      capacity: 1, participants: [seat('a', false, 2)], waitlist: [], penalized: false,
    })).toEqual({ action: 'waitlist' });
  });

  it('cours plein : un non-pénalisé prend la place du DERNIER pénalisé arrivé', () => {
    const plan = planRegistration({
      capacity: 3,
      participants: [seat('p1', true, 5), seat('a', false, 4), seat('p2', true, 1)],
      waitlist: [],
      penalized: false,
    });
    expect(plan).toEqual({ action: 'participant', bumpUserId: 'p2' });
  });

  it('pas de rétrogradation si des non-pénalisés attendent déjà (ils restent prioritaires)', () => {
    expect(planRegistration({
      capacity: 1,
      participants: [seat('p1', true, 5)],
      waitlist: [seat('w', false, 1)],
      penalized: false,
    })).toEqual({ action: 'waitlist' });
  });

  it('un pénalisé prend une place libre si personne n\'attend', () => {
    expect(planRegistration({ capacity: 2, participants: [], waitlist: [], penalized: true }))
      .toEqual({ action: 'participant' });
  });

  it('un pénalisé ne passe jamais devant une file existante', () => {
    expect(planRegistration({ capacity: 5, participants: [], waitlist: [seat('p', true, 1)], penalized: true }))
      .toEqual({ action: 'waitlist' });
  });

  it('un pénalisé ne déloge personne d\'un cours plein', () => {
    expect(planRegistration({ capacity: 1, participants: [seat('p1', true, 5)], waitlist: [], penalized: true }))
      .toEqual({ action: 'waitlist' });
  });

  it('file d\'attente : non-pénalisés d\'abord, puis pénalisés, chacun par ordre d\'arrivée', () => {
    const order = sortWaitlist([
      seat('p-early', true, 10),
      seat('n-late', false, 1),
      seat('p-late', true, 2),
      seat('n-early', false, 5),
    ]).map(s => s.userId);
    expect(order).toEqual(['n-early', 'n-late', 'p-early', 'p-late']);
  });
});
