<template>
  <section :id="anchor || undefined" class="rounded-xl border border-border bg-surface p-4 text-text">
    <header class="mb-3 flex items-center justify-between gap-2">
      <h2 class="text-lg font-semibold">{{ title }}</h2>
      <span class="flex gap-1" :aria-label="`${shownStrikes} avertissement(s) sur ${report?.strikesForPenalty ?? 3}`">
        <span
          v-for="i in report?.strikesForPenalty ?? 3"
          :key="i"
          aria-hidden="true"
          class="flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold"
          :class="i <= shownStrikes ? 'bg-red-600 text-white' : 'border border-border bg-surface-2 text-text-muted'"
        >✕</span>
      </span>
    </header>

    <p v-if="loading" class="text-sm text-text-muted">Chargement…</p>

    <template v-else-if="report">
      <!-- Situation actuelle -->
      <div v-if="report.isBlocked" class="mb-3 rounded-lg bg-red-900 p-3 text-white">
        <p class="font-bold">🚫 Compte bloqué jusqu'au {{ formatDay(report.blockedUntil) }}</p>
        <p class="mt-1 text-sm">
          Nouvel avertissement pendant la pénalité : plus aucune inscription aux cours possible d'ici là.
        </p>
      </div>
      <div v-else-if="report.isPenalized" class="mb-3 rounded-lg bg-red-600 p-3 text-white">
        <p class="font-bold">⛔ Pénalité en cours jusqu'au {{ formatDay(report.penaltyUntil) }}</p>
        <p class="mt-1 text-sm">
          Tu passes après les autres membres : ta place peut être reprise par un membre non pénalisé qui
          s'inscrit après toi, et en liste d'attente tu passes en dernier. Un nouvel avertissement d'ici là
          bloque le compte. Les avertissements seront remis à zéro à la fin de la pénalité.
        </p>
      </div>
      <p v-else-if="report.activeStrikes === 0" class="mb-3 rounded-lg bg-green-600/10 p-3 text-sm text-green-800 dark:text-green-300">
        ✅ Aucun avertissement : tout est en ordre.
      </p>
      <p v-else class="mb-3 rounded-lg bg-orange-500/10 p-3 text-sm text-orange-900 dark:text-orange-200">
        {{ report.activeStrikes }} avertissement{{ report.activeStrikes > 1 ? "s" : "" }} sur {{ report.strikesForPenalty }}.
        À {{ report.strikesForPenalty }} avertissements en 3 semaines : 4 semaines de pénalité.
      </p>

      <!-- Détail des avertissements -->
      <ul v-if="report.strikes.length" class="divide-y divide-border">
        <li v-for="s in report.strikes" :key="s.id" class="py-2 text-sm">
          <p class="font-semibold">❌ {{ STRIKE_LABELS[s.type] || s.type }}</p>
          <p class="text-text-muted">
            {{ s.eventName || "Cours" }}<template v-if="s.eventDate"> du {{ formatDayTime(s.eventDate) }}</template>
            · reçue le {{ formatDay(s.createdAt) }}
          </p>
          <p class="text-xs text-text-muted">
            <template v-if="s.expiresAt">Expire le {{ formatDay(s.expiresAt) }}</template>
            <template v-else>Effacée à la fin de la pénalité</template>
          </p>
        </li>
      </ul>

      <details v-if="showRules" class="mt-3 text-sm">
        <summary class="min-h-11 cursor-pointer py-2 font-medium">Comment fonctionnent les avertissements ?</summary>
        <ul class="list-disc space-y-1 pl-5 text-text-muted">
          <li>Inscriptions et désinscriptions fermées 90 min avant le cours.</li>
          <li>Se désinscrire moins de 6 h avant le cours = 1 avertissement (sauf si tu as été inscrit depuis la liste d'attente moins de 5 h avant).</li>
          <li>Être absent sans s'être désinscrit = 1 avertissement.</li>
          <li>Un avertissement compte pendant 3 semaines. 3 avertissements = 4 semaines de pénalité.</li>
          <li>Nouvel avertissement pendant la pénalité = compte bloqué jusqu'à la fin de celle-ci.</li>
        </ul>
        <NuxtLink to="/reglement#article-4" class="mt-2 inline-block min-h-11 py-2 underline">Lire le règlement complet</NuxtLink>
      </details>
    </template>
  </section>
</template>

<script setup>
import { STRIKE_LABELS, formatDay, formatDayTime } from "~/composables/useDiscipline";

const props = defineProps({
  report: { type: Object, default: null },
  loading: { type: Boolean, default: false },
  title: { type: String, default: "Fiabilité" },
  anchor: { type: String, default: "" },
  showRules: { type: Boolean, default: true },
});

const shownStrikes = computed(() => {
  const r = props.report;
  if (!r) return 0;
  return r.isPenalized || r.isBlocked ? r.strikesForPenalty : Math.min(r.activeStrikes, r.strikesForPenalty);
});
</script>
