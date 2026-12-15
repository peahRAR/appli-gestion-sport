// État partagé du système d'avertissements pour l'utilisateur connecté
// (indicateur permanent, profil, page des absences).
type StrikeType = "late_cancel" | "no_show";

export interface DisciplineReport {
  strikes: {
    id: number;
    type: StrikeType;
    createdAt: string;
    eventName: string | null;
    eventDate: string | null;
    expiresAt: string | null;
  }[];
  activeStrikes: number;
  strikesForPenalty: number;
  isPenalized: boolean;
  penaltyUntil: string | null;
  isBlocked: boolean;
  blockedUntil: string | null;
  canMarkAbsence?: boolean;
}

export const STRIKE_LABELS: Record<StrikeType, string> = {
  late_cancel: "Désinscription de dernière minute",
  no_show: "Absence non prévenue",
};

function validToken(): string | null {
  if (typeof window === "undefined") return null;
  const token = localStorage.getItem("accessToken");
  if (!token) return null;
  try {
    const { exp } = JSON.parse(atob(token.split(".")[1]));
    if (exp && exp * 1000 < Date.now()) return null;
  } catch {
    return null;
  }
  return token;
}

export function formatDay(value: string | Date | null | undefined): string {
  if (!value) return "";
  return new Date(value).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export function formatDayTime(value: string | Date | null | undefined): string {
  if (!value) return "";
  return new Date(value).toLocaleString("fr-FR", {
    weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
  });
}

export function useDiscipline() {
  const report = useState<DisciplineReport | null>("discipline-report", () => null);
  const config = useRuntimeConfig();

  async function refresh(): Promise<void> {
    const token = validToken();
    if (!token) {
      report.value = null;
      return;
    }
    try {
      const res = await fetch(`${config.public.siteUrl}/discipline/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) report.value = await res.json();
    } catch (error) {
      console.error("Chargement des avertissements impossible :", error);
    }
  }

  return { report, refresh };
}
