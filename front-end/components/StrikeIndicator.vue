<template>
  <!-- Pastille permanente : nombre de croix, ou pénalité / blocage en cours -->
  <NuxtLink
    v-if="report && !hidden"
    to="/profil#fiabilite"
    class="fixed left-3 z-40 flex min-h-11 items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-semibold shadow-lg"
    :class="tone.classes"
    style="bottom: max(1rem, env(safe-area-inset-bottom))"
    :aria-label="tone.aria"
  >
    <span aria-hidden="true" class="flex gap-0.5">
      <span
        v-for="i in report.strikesForPenalty"
        :key="i"
        class="flex h-5 w-5 items-center justify-center rounded-full text-xs"
        :class="i <= shownStrikes ? 'bg-red-600 text-white' : 'bg-black/10 text-transparent dark:bg-white/15'"
      >✕</span>
    </span>
    <span>{{ tone.label }}</span>
  </NuxtLink>
</template>

<script setup>
import { useDiscipline, formatDay } from "~/composables/useDiscipline";

const { report, refresh } = useDiscipline();
const route = useRoute();

// Pas sur les pages publiques (connexion, réinitialisation, CGU).
const hidden = computed(() => ["/reset-password", "/terms"].includes(route.path));

const shownStrikes = computed(() => {
  const r = report.value;
  if (!r) return 0;
  return r.isPenalized || r.isBlocked ? r.strikesForPenalty : Math.min(r.activeStrikes, r.strikesForPenalty);
});

const tone = computed(() => {
  const r = report.value;
  if (r?.isBlocked) {
    return {
      label: `Bloqué jusqu'au ${formatDay(r.blockedUntil)}`,
      aria: `Compte bloqué jusqu'au ${formatDay(r.blockedUntil)}. Voir le détail.`,
      classes: "bg-red-900 text-white border-red-950",
    };
  }
  if (r?.isPenalized) {
    return {
      label: `Pénalisé jusqu'au ${formatDay(r.penaltyUntil)}`,
      aria: `Pénalité en cours jusqu'au ${formatDay(r.penaltyUntil)}. Voir le détail.`,
      classes: "bg-red-600 text-white border-red-700 animate-pulse-slow",
    };
  }
  const n = r?.activeStrikes ?? 0;
  return {
    label: `${n}/${r?.strikesForPenalty ?? 3}`,
    aria: `${n} croix sur ${r?.strikesForPenalty ?? 3}. Voir le détail.`,
    classes: n === 0
      ? "bg-surface text-text border-border"
      : "bg-orange-100 text-orange-900 border-orange-300 dark:bg-orange-950 dark:text-orange-100 dark:border-orange-800",
  };
});

onMounted(refresh);
watch(() => route.fullPath, refresh);
</script>

<style scoped>
@keyframes pulse-slow {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.8; }
}
.animate-pulse-slow {
  animation: pulse-slow 2.5s ease-in-out infinite;
}
@media (prefers-reduced-motion: reduce) {
  .animate-pulse-slow { animation: none; }
}
</style>
