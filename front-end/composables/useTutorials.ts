// Données du tutoriel (catégories + techniques) et petits utilitaires d'affichage.
export interface TutorialTechnique {
  id: number;
  categoryId: number;
  name: string;
  theme: string | null;
  label: string | null;
  youtubeId: string;
  startSeconds: number | null;
  endSeconds: number | null;
}

export interface TutorialCategory {
  id: number;
  name: string;
  color: string | null;
  techniques: TutorialTechnique[];
}

/** Pastille de couleur des catégories (fond + texte lisible). */
export const CATEGORY_COLORS: Record<string, { label: string; classes: string; dot: string }> = {
  blanc: { label: "Blanc", classes: "bg-white text-neutral-900 border-neutral-300", dot: "bg-white border border-neutral-300" },
  jaune: { label: "Jaune", classes: "bg-yellow-300 text-neutral-900 border-yellow-400", dot: "bg-yellow-300" },
  orange: { label: "Orange", classes: "bg-orange-500 text-white border-orange-600", dot: "bg-orange-500" },
  vert: { label: "Vert", classes: "bg-green-600 text-white border-green-700", dot: "bg-green-600" },
  bleu: { label: "Bleu", classes: "bg-blue-600 text-white border-blue-700", dot: "bg-blue-600" },
  violet: { label: "Violet", classes: "bg-violet-600 text-white border-violet-700", dot: "bg-violet-600" },
  marron: { label: "Marron", classes: "bg-amber-800 text-white border-amber-900", dot: "bg-amber-800" },
  rouge: { label: "Rouge", classes: "bg-red-600 text-white border-red-700", dot: "bg-red-600" },
  noir: { label: "Noir", classes: "bg-neutral-900 text-white border-black dark:border-neutral-600", dot: "bg-neutral-900 dark:border dark:border-neutral-500" },
  gris: { label: "Gris", classes: "bg-neutral-500 text-white border-neutral-600", dot: "bg-neutral-500" },
};

export function categoryClasses(color: string | null): string {
  return (color && CATEGORY_COLORS[color]?.classes) || "bg-surface-2 text-text border-border";
}

export function categoryDot(color: string | null): string {
  return (color && CATEGORY_COLORS[color]?.dot) || "bg-surface-2 border border-border";
}

/** 75 → « 1:15 ». */
export function formatSeconds(s: number | null | undefined): string {
  if (s == null) return "";
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
}

/** « 1:15 », « 75 », « 1m15 » → 75 ; vide → null ; invalide → NaN. */
export function parseSeconds(input: string): number | null {
  const v = (input ?? "").trim();
  if (!v) return null;
  if (/^\d+$/.test(v)) return Number(v);
  const m = /^(\d+)\s*[:m]\s*(\d{1,2})\s*s?$/.exec(v);
  if (!m || Number(m[2]) > 59) return NaN;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function useTutorials() {
  const config = useRuntimeConfig();
  const categories = useState<TutorialCategory[]>("tutorial-categories", () => []);
  const canEdit = useState<boolean>("tutorial-can-edit", () => false);
  const favoriteIds = useState<number[]>("tutorial-favorites", () => []);
  const loading = ref(false);
  const error = ref("");

  const headers = (json = false) => ({
    Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
    ...(json ? { "Content-Type": "application/json" } : {}),
  });

  async function load() {
    loading.value = true;
    error.value = "";
    try {
      const res = await fetch(`${config.public.siteUrl}/tutorials`, { headers: headers() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = await res.json();
      categories.value = body.categories;
      canEdit.value = !!body.canEdit;
      favoriteIds.value = body.favoriteIds ?? [];
    } catch (e) {
      console.error(e);
      error.value = "Le tutoriel n'a pas pu être chargé. Réessaie dans quelques instants.";
    } finally {
      loading.value = false;
    }
  }

  /** Appel d'écriture : renvoie le JSON ou lève une erreur avec le message du serveur. */
  async function send(method: string, path: string, body?: unknown) {
    const res = await fetch(`${config.public.siteUrl}/tutorials${path}`, {
      method,
      headers: headers(body !== undefined),
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (res.status === 204) return null;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = Array.isArray(data.message) ? data.message.join(" ") : data.message;
      throw new Error(res.status === 403 ? "Tu n'as pas le droit de modifier le tutoriel." : msg || `Erreur ${res.status}`);
    }
    return data;
  }

  /** Ajoute / retire un favori tout de suite à l'écran, puis l'enregistre (annulé si échec). */
  async function toggleFavorite(id: number): Promise<boolean> {
    const was = favoriteIds.value.includes(id);
    favoriteIds.value = was ? favoriteIds.value.filter(f => f !== id) : [...favoriteIds.value, id];
    try {
      await send(was ? "DELETE" : "PUT", `/techniques/${id}/favorite`);
      return true;
    } catch (e) {
      console.error(e);
      favoriteIds.value = was ? [...favoriteIds.value, id] : favoriteIds.value.filter(f => f !== id);
      return false;
    }
  }

  return { categories, canEdit, favoriteIds, loading, error, load, send, toggleFavorite };
}
