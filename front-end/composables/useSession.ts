// Lecture de la session depuis le JWT stocké (l'app est en SPA, ssr: false).
export interface Session {
  authenticated: boolean;
  role: number;
  userId: string | null;
}

export function readSession(): Session {
  const none: Session = { authenticated: false, role: 0, userId: null };
  if (typeof window === "undefined") return none;
  const token = localStorage.getItem("accessToken");
  if (!token) return none;
  try {
    const payload = JSON.parse(atob(token.split(".")[1]));
    if (payload.exp && payload.exp * 1000 < Date.now()) return none;
    return { authenticated: true, role: Number(payload.role) || 0, userId: payload.sub ?? payload.id ?? null };
  } catch {
    return none;
  }
}

export function logout(): void {
  localStorage.removeItem("accessToken");
  document.location.href = "/";
}
