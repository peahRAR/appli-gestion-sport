<!-- Visibilité d'un cours : visible tout de suite, masqué, ou publié
     automatiquement à une date choisie (le serveur le bascule en visible). -->
<template>
  <fieldset class="flex flex-col gap-2">
    <legend class="mb-1 text-sm font-semibold">Visibilité pour les membres</legend>
    <div class="grid grid-cols-3 gap-1 rounded-xl border border-border bg-surface-2 p-1" role="radiogroup">
      <button v-for="m in modes" :key="m.id" type="button" role="radio" :aria-checked="mode === m.id"
        class="flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-xs font-semibold transition-colors"
        :class="mode === m.id ? m.active : 'text-text-muted'" @click="setMode(m.id)">
        <Icon :name="m.icon" class="h-5 w-5" />
        {{ m.label }}
      </button>
    </div>

    <div v-if="mode === 'scheduled'" class="flex flex-col gap-1">
      <label :for="inputId" class="text-sm font-semibold">Publier le</label>
      <input :id="inputId" type="datetime-local" :value="localValue" :min="minLocal" :max="maxLocal"
        class="min-h-11 rounded-md border border-border bg-surface-2 px-3" @input="onDateInput" />
      <p class="text-xs text-text-muted">
        <template v-if="publishAt">Le cours apparaîtra tout seul {{ describe(publishAt) }} et les membres seront prévenus.</template>
        <template v-else>Choisis la date et l'heure de publication.</template>
      </p>
      <p v-if="error" class="text-xs font-semibold text-red-600">{{ error }}</p>
    </div>
    <p v-else class="text-xs text-text-muted">
      {{ mode === 'visible' ? 'Les membres voient le cours et peuvent s’inscrire.' : 'Seuls les admins voient le cours.' }}
    </p>
  </fieldset>
</template>

<script setup>
import { computed, ref, watch } from "vue";
import { toLocalInput, fromLocalInput, describePublication } from "~/composables/usePublication";

const props = defineProps({
  visible: { type: Boolean, default: true },
  publishAt: { type: String, default: null },
  // Début du cours (ISO) : la publication doit avoir lieu avant.
  courseStart: { type: String, default: null },
});
const emit = defineEmits(["update:visible", "update:publishAt", "mode"]);

const inputId = `publish-at-${Math.random().toString(36).slice(2, 8)}`;
const modes = [
  { id: "visible", label: "Visible", icon: "ph:eye", active: "bg-green-600 text-white" },
  { id: "hidden", label: "Masqué", icon: "ph:eye-slash", active: "bg-surface text-text shadow-sm" },
  { id: "scheduled", label: "Programmé", icon: "ph:clock", active: "bg-accent text-accent-fg" },
];

const scheduling = ref(!props.visible && !!props.publishAt);
watch(() => [props.visible, props.publishAt], ([v, p]) => {
  if (v) scheduling.value = false;
  else if (p) scheduling.value = true;
});
const mode = computed(() => (props.visible ? "visible" : scheduling.value ? "scheduled" : "hidden"));
// Le parent en a besoin pour refuser « Programmé » sans date.
watch(mode, m => emit("mode", m), { immediate: true });

function setMode(id) {
  scheduling.value = id === "scheduled";
  emit("update:visible", id === "visible");
  if (id !== "scheduled") emit("update:publishAt", null);
}

const localValue = computed(() => toLocalInput(props.publishAt));
const minLocal = computed(() => toLocalInput(new Date().toISOString()));
const maxLocal = computed(() => (props.courseStart ? toLocalInput(props.courseStart) : undefined));
function onDateInput(e) {
  emit("update:publishAt", fromLocalInput(e.target.value));
}

const error = computed(() => {
  if (mode.value !== "scheduled" || !props.publishAt) return "";
  if (props.courseStart && new Date(props.publishAt) >= new Date(props.courseStart)) {
    return "La publication doit avoir lieu avant le début du cours.";
  }
  return "";
});
const describe = describePublication;
</script>
