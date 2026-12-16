import { BadRequestException } from '@nestjs/common';

// Validation des saisies du tutoriel (fonctions pures, testées unitairement).

export const TUTORIAL_COLORS = ['blanc', 'jaune', 'orange', 'vert', 'bleu', 'violet', 'marron', 'rouge', 'noir', 'gris'] as const;
export type TutorialColor = (typeof TUTORIAL_COLORS)[number];

const YT_ID = /^[A-Za-z0-9_-]{11}$/;
const MAX_SECONDS = 6 * 3600;

/** « 90 », « 90s », « 1m30s », « 1h2m3s » → secondes. */
function parseTimeParam(raw: string | null): number | null {
  if (!raw) return null;
  if (/^\d+$/.test(raw)) return Number(raw);
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(raw);
  if (!m || !raw) return null;
  return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
}

/**
 * Extrait l'identifiant d'une vidéo YouTube depuis un lien (watch, youtu.be,
 * shorts, embed, live, nocookie) ou un identifiant brut. Renvoie aussi le
 * temps de départ s'il est dans le lien (?t=… / ?start=…).
 */
export function parseYoutube(input: string): { id: string; start: number | null } | null {
  const raw = (input ?? '').trim();
  if (YT_ID.test(raw)) return { id: raw, start: null };
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^(www\.|m\.|music\.)/, '');
  let id: string | null = null;
  if (host === 'youtu.be') {
    id = url.pathname.split('/')[1] ?? null;
  } else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (url.pathname === '/watch') id = url.searchParams.get('v');
    else {
      const m = /^\/(?:shorts|embed|live|v)\/([^/?#]+)/.exec(url.pathname);
      id = m?.[1] ?? null;
    }
  }
  if (!id || !YT_ID.test(id)) return null;
  const start = parseTimeParam(url.searchParams.get('t') ?? url.searchParams.get('start'));
  return { id, start };
}

function optionalText(value: unknown, field: string, max: number): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw new BadRequestException(`« ${field} » doit être un texte.`);
  const v = value.trim();
  if (!v) return null;
  if (v.length > max) throw new BadRequestException(`« ${field} » : ${max} caractères maximum.`);
  return v;
}

function requiredText(value: unknown, field: string, max: number): string {
  const v = optionalText(value, field, max);
  if (!v) throw new BadRequestException(`« ${field} » est obligatoire.`);
  return v;
}

function optionalSeconds(value: unknown, field: string): number | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > MAX_SECONDS) {
    throw new BadRequestException(`« ${field} » doit être un nombre de secondes valide.`);
  }
  return value;
}

export interface CategoryInput {
  name?: string;
  color?: TutorialColor | null;
}

export function parseCategoryInput(body: any, partial: boolean): CategoryInput {
  const out: CategoryInput = {};
  if (!partial || body?.name !== undefined) out.name = requiredText(body?.name, 'Nom', 80);
  if (body?.color !== undefined) {
    if (body.color === null || body.color === '') out.color = null;
    else if (TUTORIAL_COLORS.includes(body.color)) out.color = body.color;
    else throw new BadRequestException('Couleur inconnue.');
  }
  return out;
}

export interface TechniqueInput {
  categoryId?: number;
  name?: string;
  theme?: string | null;
  label?: string | null;
  youtubeId?: string;
  startSeconds?: number | null;
  endSeconds?: number | null;
}

/**
 * `video` : lien YouTube ou identifiant. Si le lien contient un temps (?t=)
 * et qu'aucun début n'est saisi, il sert de début.
 */
export function parseTechniqueInput(body: any, partial: boolean): TechniqueInput {
  const out: TechniqueInput = {};
  if (!partial || body?.categoryId !== undefined) {
    if (!Number.isInteger(body?.categoryId) || body.categoryId <= 0) {
      throw new BadRequestException('Catégorie invalide.');
    }
    out.categoryId = body.categoryId;
  }
  if (!partial || body?.name !== undefined) out.name = requiredText(body?.name, 'Nom', 200);
  if (body?.theme !== undefined) out.theme = optionalText(body.theme, 'Thème', 80);
  if (body?.label !== undefined) out.label = optionalText(body.label, 'Numéro', 20);

  let linkStart: number | null = null;
  if (!partial || body?.video !== undefined) {
    const yt = parseYoutube(typeof body?.video === 'string' ? body.video : '');
    if (!yt) throw new BadRequestException('Lien YouTube non reconnu.');
    out.youtubeId = yt.id;
    linkStart = yt.start;
  }
  if (body?.startSeconds !== undefined) out.startSeconds = optionalSeconds(body.startSeconds, 'Début');
  if (out.startSeconds == null && linkStart != null && body?.startSeconds == null) out.startSeconds = linkStart;
  if (body?.endSeconds !== undefined) out.endSeconds = optionalSeconds(body.endSeconds, 'Fin');
  return out;
}

/** Vérifie fin > début une fois l'état final connu (création ou fusion avec l'existant). */
export function assertTimeRange(start: number | null, end: number | null): void {
  if (start != null && end != null && end <= start) {
    throw new BadRequestException('La fin doit être après le début.');
  }
}

/** Les identifiants d'un réordonnancement doivent être exactement l'ensemble existant. */
export function assertSameIds(given: unknown, existing: number[]): number[] {
  if (!Array.isArray(given) || !given.every(n => Number.isInteger(n))) {
    throw new BadRequestException('« ids » doit être une liste de nombres.');
  }
  const ids = given as number[];
  const a = [...ids].sort((x, y) => x - y);
  const b = [...existing].sort((x, y) => x - y);
  if (new Set(ids).size !== ids.length || a.length !== b.length || a.some((v, i) => v !== b[i])) {
    throw new BadRequestException('La liste ne correspond pas aux éléments existants. Recharge la page.');
  }
  return ids;
}
