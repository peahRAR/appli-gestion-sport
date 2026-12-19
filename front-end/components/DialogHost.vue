<!-- Affiche les messages et confirmations demandés via useDialog(). -->
<template>
  <TheModal :isOpen="!!current" :title="current?.title || defaultTitle" :showClose="current?.kind === 'alert'"
    @close="answer(false)">
    <div v-if="current" class="flex flex-col gap-5">
      <p class="flex items-start gap-3 whitespace-pre-line text-base">
        <Icon v-if="icon" :name="icon.name" class="mt-0.5 h-6 w-6 shrink-0" :class="icon.cls" aria-hidden="true" />
        <span>{{ current.message }}</span>
      </p>
      <div class="flex gap-2">
        <button v-if="current.kind === 'confirm'" type="button" class="ui-btn ui-btn-secondary flex-1" @click="answer(false)">
          {{ current.cancelLabel || "Annuler" }}
        </button>
        <button ref="okButton" type="button" class="ui-btn flex-1"
          :class="current.danger ? 'ui-btn-danger' : 'ui-btn-primary'" @click="answer(true)">
          {{ current.confirmLabel || (current.kind === "confirm" ? "Confirmer" : "OK") }}
        </button>
      </div>
    </div>
  </TheModal>
</template>

<script setup>
import { useDialog } from "~/composables/useDialog";

const { queue, close } = useDialog();
const current = computed(() => queue.value[0] || null);
const okButton = ref(null);

const defaultTitle = computed(() => {
  if (!current.value) return "";
  if (current.value.kind === "confirm") return "Confirmation";
  return current.value.tone === "error" ? "Oups" : "Information";
});
const icon = computed(() => {
  const c = current.value;
  if (!c) return null;
  if (c.danger) return { name: "ph:warning-fill", cls: "text-red-600" };
  if (c.tone === "error") return { name: "ph:warning-circle-fill", cls: "text-red-600" };
  if (c.tone === "success") return { name: "ph:check-circle-fill", cls: "text-green-600" };
  return null;
});

// Fermer (croix, fond, Échap) = Annuler pour une confirmation, OK pour un message.
function answer(value) {
  if (current.value) close(current.value.id, current.value.kind === "alert" ? true : value);
}

// Focus sur le bouton principal pour valider au clavier.
watch(current, async c => {
  if (!c) return;
  await nextTick();
  okButton.value?.focus();
});
</script>
