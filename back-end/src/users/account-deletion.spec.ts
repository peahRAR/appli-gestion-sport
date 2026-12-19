import { canDeleteAccount, hasAccountDeletionRight } from './account-deletion';

const member = { id: 'm', role: 0 };
const otherMember = { id: 'm2', role: 0 };
const admin = { id: 'a2', role: 1 };
const superAdmin = { id: 's', role: 2 };

describe('suppression de comptes', () => {
  it('chacun peut supprimer son propre compte', () => {
    expect(canDeleteAccount({ ...member, canDeleteAccounts: false }, member)).toBe(true);
  });
  it('un membre ne peut pas supprimer le compte d’un autre, même avec le drapeau', () => {
    expect(canDeleteAccount({ ...member, canDeleteAccounts: true }, otherMember)).toBe(false);
    expect(hasAccountDeletionRight({ ...member, canDeleteAccounts: true })).toBe(false);
  });
  it('un admin sans le droit ne peut rien supprimer', () => {
    const actor = { id: 'a', role: 1, canDeleteAccounts: false };
    expect(hasAccountDeletionRight(actor)).toBe(false);
    expect(canDeleteAccount(actor, member)).toBe(false);
  });
  it('un admin avec le droit supprime les membres, pas les admins ni le super admin', () => {
    const actor = { id: 'a', role: 1, canDeleteAccounts: true };
    expect(hasAccountDeletionRight(actor)).toBe(true);
    expect(canDeleteAccount(actor, member)).toBe(true);
    expect(canDeleteAccount(actor, admin)).toBe(false);
    expect(canDeleteAccount(actor, superAdmin)).toBe(false);
  });
  it('le super admin peut tout supprimer', () => {
    const actor = { ...superAdmin, canDeleteAccounts: false };
    expect(hasAccountDeletionRight(actor)).toBe(true);
    expect(canDeleteAccount(actor, admin)).toBe(true);
  });
});
