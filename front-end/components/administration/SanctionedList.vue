<template>
  <section class="text-text">
    <h2 class="mb-3 text-xl font-semibold">Sanctions en cours</h2>
    <p v-if="error" class="text-sm text-red-600">{{ error }}</p>

    <h3 class="mb-1 font-semibold">🚫 Comptes bloqués ({{ blocked.length }})</h3>
    <p v-if="!blocked.length" class="mb-4 text-sm text-text-muted">Aucun compte bloqué.</p>
    <ul v-else class="mb-4 divide-y divide-border">
      <li v-for="u in blocked" :key="u.id" class="flex items-center justify-between gap-2 py-2 text-sm">
        <span class="font-semibold capitalize">{{ u.firstname }} {{ u.name }}</span>
        <span class="shrink-0 text-red-700 dark:text-red-300">jusqu'au {{ formatDay(u.blockedUntil) }}</span>
      </li>
    </ul>

    <h3 class="mb-1 font-semibold">⛔ Pénalisés ({{ penalized.length }})</h3>
    <p v-if="!penalized.length" class="text-sm text-text-muted">Personne n'est pénalisé.</p>
    <ul v-else class="divide-y divide-border">
      <li v-for="u in penalized" :key="u.id" class="flex items-center justify-between gap-2 py-2 text-sm">
        <span class="font-semibold capitalize">{{ u.firstname }} {{ u.name }}</span>
        <span class="shrink-0 text-text-muted">jusqu'au {{ formatDay(u.penaltyUntil) }}</span>
      </li>
    </ul>
  </section>
</template>

<script setup>
import { formatDay } from "~/composables/useDiscipline";

const props = defineProps({ baseUrl: { type: String, required: true } });
const list = ref([]);
const error = ref("");

// Un compte bloqué est forcément pénalisé : on ne l'affiche qu'une fois.
const blocked = computed(() => list.value.filter(u => u.blockedUntil));
const penalized = computed(() => list.value.filter(u => !u.blockedUntil));

async function load() {
  error.value = "";
  try {
    const res = await fetch(`${props.baseUrl}/discipline/sanctioned`, {
      headers: { Authorization: `Bearer ${localStorage.getItem("accessToken")}` },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    list.value = await res.json();
  } catch (e) {
    console.error(e);
    error.value = "Impossible de charger les sanctions.";
  }
}

onMounted(load);
defineExpose({ reload: load });
</script>
