// Petits messages de confirmation qui disparaissent seuls (ToastHost.vue).
export interface Toast {
  id: number;
  message: string;
  tone: "success" | "info" | "error";
}

let nextId = 1;

export function useToast() {
  const toasts = useState<Toast[]>("toasts", () => []);

  function dismiss(id: number) {
    toasts.value = toasts.value.filter(t => t.id !== id);
  }

  function show(message: string, tone: Toast["tone"] = "success", durationMs = 3000) {
    const id = nextId++;
    toasts.value = [...toasts.value.slice(-2), { id, message, tone }];
    setTimeout(() => dismiss(id), durationMs);
  }

  return { toasts, show, dismiss };
}
