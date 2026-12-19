<template>
  <section class="text-text">

    <!-- Filtres par type -->
    <div class="mb-3 flex flex-wrap gap-2" role="tablist" aria-label="Filtrer le journal">
      <button
        v-for="f in filters"
        :key="f.value"
        type="button"
        role="tab"
        :aria-selected="type === f.value"
        class="min-h-9 rounded-full border px-3 text-sm font-semibold"
        :class="type === f.value ? 'border-accent bg-accent text-accent-fg' : 'border-border bg-surface'"
        @click="setType(f.value)"
      >
        {{ f.label }}
      </button>
    </div>

    <p v-if="error" class="rounded-md bg-red-600/10 p-3 text-sm text-red-700 dark:text-red-300">{{ error }}</p>
    <p v-else-if="!loading && entries.length === 0" class="py-6 text-center text-sm text-text-muted">
      Rien à afficher pour l'instant.
    </p>

    <ol class="space-y-2">
      <li v-for="e in entries" :key="e.id" class="rounded-xl border border-border bg-surface p-3">
        <p class="text-xs text-text-muted">{{ formatDayTime(e.createdAt) }}</p>
        <p class="mt-1 text-sm">
          <Icon :name="e.type === 'penalty_end' ? 'ph:check-circle-fill' : 'ph:warning-circle-fill'"
            class="mr-0.5 inline h-4 w-4 align-[-2px]" :class="e.type === 'penalty_end' ? 'text-green-600' : 'text-orange-600'"
            aria-hidden="true" />
          <strong class="capitalize">{{ fullName(e.user) }}</strong>
          <template v-if="e.type === 'late_cancel'">
            s'est désinscrit{{ e.details?.hoursBefore != null ? ` ${formatHours(e.details.hoursBefore)} avant` : "" }}
            le cours « {{ e.eventName || "?" }} » du {{ formatDayTime(e.eventDate) }}.
          </template>
          <template v-else-if="e.type === 'no_show'">
            était absent sans prévenir au cours « {{ e.eventName || "?" }} » du {{ formatDayTime(e.eventDate) }}<template v-if="e.actor"> (signalé par {{ fullName(e.actor) }})</template>.
          </template>
          <template v-else-if="e.type === 'penalty_end'">
            a terminé sa pénalité : ses avertissements sont remis à zéro.
          </template>
        </p>
        <p v-if="e.type !== 'penalty_end'" class="mt-1 text-sm font-semibold" :class="consequenceClass(e)">
          {{ consequenceText(e) }}
        </p>
      </li>
    </ol>

    <button
      v-if="nextBefore"
      type="button"
      class="ui-btn ui-btn-secondary mt-3 w-full"
      :disabled="loading"
      @click="load(false)"
    >
      {{ loading ? "Chargement…" : "Voir plus" }}
    </button>
  </section>
</template>

<script setup>
import { formatDay, formatDayTime } from "~/composables/useDiscipline";

const props = defineProps({ baseUrl: { type: String, required: true } });

const filters = [
  { value: "", label: "Tout" },
  { value: "late_cancel", label: "Désinscriptions tardives" },
  { value: "no_show", label: "Absences" },
  { value: "penalty_end", label: "Fins de pénalité" },
];

const type = ref("");
const entries = ref([]);
const nextBefore = ref(null);
const loading = ref(false);
const error = ref("");

const fullName = u => (u ? [u.firstname, u.name].filter(Boolean).join(" ") : "Compte supprimé");
const formatHours = h => (h >= 1 ? `${String(h).replace(".", ",")} h` : `${Math.round(h * 60)} min`);

function consequenceText(e) {
  const d = e.details || {};
  if (d.consequence === "blocked") return `→ Récidive pendant la pénalité : compte bloqué jusqu'au ${formatDay(d.until)}.`;
  if (d.consequence === "penalty") return `→ ${d.strikesAfter}e avertissement : pénalisé jusqu'au ${formatDay(d.until)}.`;
  return `→ ${d.strikesAfter ?? "?"} avertissement${d.strikesAfter > 1 ? "s" : ""} sur 3.`;
}
function consequenceClass(e) {
  const c = e.details?.consequence;
  if (c === "blocked") return "text-red-800 dark:text-red-300";
  if (c === "penalty") return "text-red-600 dark:text-red-400";
  return "text-orange-700 dark:text-orange-300";
}

async function load(reset) {
  loading.value = true;
  error.value = "";
  try {
    const params = new URLSearchParams();
    if (type.value) params.set("type", type.value);
    if (!reset && nextBefore.value) params.set("before", String(nextBefore.value));
    const res = await fetch(`${props.baseUrl}/discipline/logs?${params}`, {
      headers: { Authorization: `Bearer ${localStorage.getItem("accessToken")}` },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    entries.value = reset ? data.entries : [...entries.value, ...data.entries];
    nextBefore.value = data.nextBefore;
  } catch (e) {
    console.error(e);
    error.value = "Impossible de charger le journal. Réessaie plus tard.";
  } finally {
    loading.value = false;
  }
}

function setType(value) {
  type.value = value;
  nextBefore.value = null;
  load(true);
}

onMounted(() => load(true));
defineExpose({ reload: () => load(true) });
</script>
