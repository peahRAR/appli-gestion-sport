// Fenêtres de l'app à la place de alert() / confirm() du navigateur
// (affichées par DialogHost.vue, monté une fois dans app.vue).
//
//   await useDialog().alert("Mot de passe modifié.");
//   if (await useDialog().confirm("Supprimer ce cours ?", { danger: true, confirmLabel: "Supprimer" })) { … }

export interface DialogOptions {
  title?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Action destructrice : bouton de confirmation en rouge. */
  danger?: boolean;
  tone?: "info" | "error" | "success";
}

export interface DialogState extends DialogOptions {
  id: number;
  kind: "alert" | "confirm";
  message: string;
  resolve: (value: boolean) => void;
}

let nextId = 1;

export function useDialog() {
  // File d'attente : si plusieurs messages arrivent, ils s'affichent l'un après l'autre.
  const queue = useState<DialogState[]>("dialogs", () => []);

  function open(kind: DialogState["kind"], message: string, options: DialogOptions = {}): Promise<boolean> {
    return new Promise(resolve => {
      queue.value = [...queue.value, { id: nextId++, kind, message, resolve, ...options }];
    });
  }

  function close(id: number, value: boolean) {
    const dialog = queue.value.find(d => d.id === id);
    queue.value = queue.value.filter(d => d.id !== id);
    dialog?.resolve(value);
  }

  return {
    queue,
    close,
    alert: (message: string, options?: DialogOptions) => open("alert", message, options).then(() => undefined),
    confirm: (message: string, options?: DialogOptions) => open("confirm", message, options),
  };
}
