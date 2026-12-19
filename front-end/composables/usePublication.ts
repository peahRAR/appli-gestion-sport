// Aides pour la publication programmée des cours.

// ISO (UTC) → valeur d'un <input type="datetime-local"> à l'heure locale.
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

// Valeur d'un <input type="datetime-local"> → ISO (UTC), ou null si vide.
export function fromLocalInput(value: string | null | undefined): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

// « le sam. 20/12 à 19:00 »
export function describePublication(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  const day = d.toLocaleDateString("fr-FR", { weekday: "short", day: "2-digit", month: "2-digit" });
  const time = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  return `le ${day} à ${time}`;
}

export type PublicationStatus = "visible" | "hidden" | "scheduled";

export function publicationStatus(ev: { isVisible?: boolean; is_visible?: boolean; publishAt?: string | null }): PublicationStatus {
  const visible = typeof ev?.isVisible === "boolean" ? ev.isVisible : (typeof ev?.is_visible === "boolean" ? ev.is_visible : true);
  if (visible) return "visible";
  return ev?.publishAt ? "scheduled" : "hidden";
}
