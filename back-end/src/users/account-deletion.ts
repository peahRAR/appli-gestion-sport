// Qui peut supprimer quel compte.
//
// - chacun peut supprimer son propre compte ;
// - le Super Admin peut supprimer n'importe quel compte ;
// - un Admin à qui le Super Admin a délégué le droit (can_delete_accounts)
//   peut supprimer les comptes de membres, jamais ceux d'autres admins ni du
//   Super Admin. Le droit n'a d'effet que tant que la personne est Admin.

export interface DeletionActor {
  id: string;
  role?: number;
  canDeleteAccounts: boolean;
}

export interface DeletionTarget {
  id: string;
  role?: number;
}

export function hasAccountDeletionRight(actor: DeletionActor): boolean {
  if (actor.role === 2) return true;
  return actor.role === 1 && actor.canDeleteAccounts;
}

export function canDeleteAccount(actor: DeletionActor, target: DeletionTarget): boolean {
  if (actor.id === target.id) return true;
  if (actor.role === 2) return true;
  return hasAccountDeletionRight(actor) && (target.role ?? 0) === 0;
}
