<template>
  <section class="text-text">
    <p v-if="error" class="text-sm text-red-600">{{ error }}</p>

    <h3 class="mb-2 flex items-center gap-2 font-semibold">
      <Icon name="ph:prohibit" class="h-5 w-5 text-red-600" aria-hidden="true" />
      Comptes bloqués <span class="ui-chip bg-bg text-text-muted">{{ blocked.length }}</span>
    </h3>
    <p v-if="!blocked.length" class="mb-4 text-sm text-text-muted">Aucun compte bloqué.</p>
    <ul v-else class="mb-4 flex flex-col gap-2">
      <li v-for="u in blocked" :key="u.id"
        class="flex items-center justify-between gap-2 rounded-xl border border-red-600/30 bg-red-600/5 px-3 py-2 text-sm">
        <span class="font-semibold capitalize">{{ u.firstname }} {{ u.name }}</span>
        <span class="shrink-0 text-red-700 dark:text-red-300">jusqu'au {{ formatDay(u.blockedUntil) }}</span>
      </li>
    </ul>

    <h3 class="mb-2 flex items-center gap-2 font-semibold">
      <Icon name="ph:hourglass-medium" class="h-5 w-5 text-orange-600" aria-hidden="true" />
      Pénalisés <span class="ui-chip bg-bg text-text-muted">{{ penalized.length }}</span>
    </h3>
    <p v-if="!penalized.length" class="text-sm text-text-muted">Personne n'est pénalisé.</p>
    <ul v-else class="flex flex-col gap-2">
      <li v-for="u in penalized" :key="u.id"
        class="flex items-center justify-between gap-2 rounded-xl border border-border px-3 py-2 text-sm">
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
