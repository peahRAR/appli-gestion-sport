import { BadRequestException } from '@nestjs/common';

// Publication programmée d'un cours : un cours masqué peut porter une date de
// publication (publishAt) ; à cette date il passe tout seul en visible.
//
// Règles :
// - visible ⇒ pas de date de publication (elle n'a plus de sens) ;
// - date de publication déjà passée ⇒ le cours est publié tout de suite ;
// - date future ⇒ le cours reste masqué jusque-là, et la date doit précéder
//   le début du cours.

export interface PublicationState {
  isVisible: boolean;
  publishAt: Date | null;
}

export function parsePublishAt(raw: unknown): Date | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null || raw === '') return null;
  if (typeof raw !== 'string' && !(raw instanceof Date)) {
    throw new BadRequestException('Date de publication invalide.');
  }
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) {
    throw new BadRequestException('Date de publication invalide.');
  }
  return d;
}

export function resolvePublication(
  wanted: PublicationState,
  courseStart: Date,
  now: Date = new Date(),
): PublicationState {
  if (wanted.isVisible || !wanted.publishAt) {
    return { isVisible: wanted.isVisible, publishAt: null };
  }
  if (wanted.publishAt.getTime() <= now.getTime()) {
    return { isVisible: true, publishAt: null };
  }
  if (wanted.publishAt.getTime() >= courseStart.getTime()) {
    throw new BadRequestException('La date de publication doit être avant le début du cours.');
  }
  return { isVisible: false, publishAt: wanted.publishAt };
}

// Un cours masqué dont la date de publication est échue est déjà ouvert,
// même si la tâche planifiée ne l'a pas encore basculé.
export function isOpenForMembers(
  event: { isVisible: boolean; publishAt?: Date | null },
  now: Date = new Date(),
): boolean {
  if (event.isVisible) return true;
  return !!event.publishAt && new Date(event.publishAt).getTime() <= now.getTime();
}
