<template>
  <div class="container mx-auto min-h-screen px-3 py-6 text-text">
    <div class="mb-4 flex items-start justify-between gap-3">
      <div>
        <h1 class="text-2xl font-bold">Tutoriel</h1>
        <p class="text-sm text-text-muted">Révise les techniques du programme, en vidéo.</p>
      </div>
      <NuxtLink v-if="canEdit" to="/tutoriel-gestion"
        class="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-border bg-surface px-4 text-sm font-semibold">
        <Icon name="ph:pencil-simple" class="h-4 w-4" /> Gérer
      </NuxtLink>
    </div>

    <p v-if="loading && !categories.length" class="text-sm text-text-muted">Chargement…</p>
    <p v-else-if="error" class="rounded-md bg-red-600/10 p-3 text-sm text-red-700 dark:text-red-300">{{ error }}</p>
    <p v-else-if="!allTechniques.length" class="rounded-lg bg-surface p-4 text-sm text-text-muted">
      Aucune technique pour l'instant.
    </p>

    <template v-else>
      <!-- Mode -->
      <div class="mb-4 grid grid-cols-2 gap-1 rounded-full bg-surface-2 p-1" role="tablist">
        <button v-for="m in modes" :key="m.id" type="button" role="tab" :aria-selected="mode === m.id"
          class="flex min-h-11 items-center justify-center gap-1.5 rounded-full text-sm font-semibold"
          :class="mode === m.id ? 'bg-surface text-text shadow' : 'text-text-muted'" @click="mode = m.id">
          <Icon :name="m.icon" class="h-4 w-4" /> {{ m.label }}
        </button>
      </div>

      <!-- Catégories (filtre, plusieurs possibles) -->
      <div class="mb-5 flex flex-wrap gap-2" role="group" aria-label="Catégories">
        <button v-for="c in nonEmptyCategories" :key="c.id" type="button" :aria-pressed="selected.has(c.id)"
          class="flex min-h-10 items-center gap-2 rounded-full border px-3 text-sm font-semibold transition"
          :class="selected.has(c.id) ? categoryClasses(c.color) : 'border-border bg-surface text-text-muted'"
          @click="toggleCategory(c.id)">
          <span v-if="!selected.has(c.id)" class="h-3 w-3 rounded-full" :class="categoryDot(c.color)" />
          {{ c.name }}
          <span class="rounded-full bg-black/15 px-1.5 text-xs">{{ c.techniques.length }}</span>
        </button>
        <button type="button" :aria-pressed="allSelected"
          class="min-h-10 rounded-full border px-3 text-sm font-semibold"
          :class="allSelected ? 'border-accent bg-accent text-accent-fg' : 'border-border bg-surface text-text-muted'"
          @click="selectAll">
          Tout
        </button>
      </div>

      <!-- Entraînement : une technique tirée au sort, on se la remémore, puis on vérifie -->
      <section v-if="mode === 'train'" aria-live="polite">
        <div v-if="current" class="rounded-2xl border border-border bg-surface p-4">
          <div class="mb-3 flex flex-wrap items-center gap-2 text-xs">
            <span class="rounded-full border px-2 py-0.5 font-semibold" :class="categoryClasses(categoryOf(current)?.color)">
              {{ categoryOf(current)?.name }}<template v-if="current.label"> · n° {{ current.label }}</template>
            </span>
            <span v-if="current.theme" class="rounded-full bg-surface-2 px-2 py-0.5">{{ current.theme }}</span>
          </div>
          <p class="text-xs font-semibold uppercase tracking-wide text-text-muted">Technique tirée au sort</p>
          <h2 class="mb-4 mt-1 text-2xl font-bold leading-tight">{{ current.name }}</h2>

          <TutorialVideo v-if="revealed" :key="current.id" class="mb-4" :youtube-id="current.youtubeId"
            :start="current.startSeconds" :end="current.endSeconds" :title="current.name" autostart />

          <div class="flex flex-col gap-2 sm:flex-row">
            <button v-if="!revealed" type="button"
              class="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-accent font-semibold text-accent-fg"
              @click="revealed = true">
              <Icon name="ph:eye" class="h-5 w-5" /> Voir la vidéo
            </button>
            <button type="button"
              class="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-border bg-surface-2 font-semibold"
              @click="draw()">
              <Icon name="ph:shuffle" class="h-5 w-5" /> Technique suivante
            </button>
          </div>
          <p class="mt-3 text-center text-xs text-text-muted">
            {{ remaining === 0 ? "Dernière du tirage : le suivant recommence un nouveau tour." : `Encore ${remaining} avant d'avoir tout vu.` }}
          </p>
        </div>
      </section>

      <!-- Liste : le programme dans l'ordre -->
      <section v-else>
        <label class="mb-4 flex min-h-11 items-center gap-2 rounded-xl border border-border bg-surface px-3">
          <Icon name="ph:magnifying-glass" class="h-5 w-5 text-text-muted" />
          <input v-model="search" type="search" placeholder="Rechercher une technique"
            class="min-w-0 flex-1 bg-transparent py-2 outline-none" />
        </label>
        <p v-if="!filteredCategories.length" class="text-sm text-text-muted">Aucune technique ne correspond.</p>
        <div v-for="c in filteredCategories" :key="c.id" class="mb-6">
          <h2 class="mb-3 flex items-center gap-2 text-lg font-bold">
            <span class="h-4 w-4 rounded-full" :class="categoryDot(c.color)" /> {{ c.name }}
          </h2>
          <ul class="grid gap-4 md:grid-cols-2">
            <li v-for="t in c.techniques" :key="t.id" class="rounded-2xl border border-border bg-surface p-3">
              <TutorialVideo :youtube-id="t.youtubeId" :start="t.startSeconds" :end="t.endSeconds" :title="t.name" />
              <div class="mt-2 flex items-start gap-2">
                <span v-if="t.label" class="shrink-0 rounded-md border px-1.5 text-xs font-bold leading-5"
                  :class="categoryClasses(c.color)">{{ t.label }}</span>
                <div class="min-w-0">
                  <p class="font-semibold leading-tight">{{ t.name }}</p>
                  <p v-if="t.theme" class="text-xs text-text-muted">{{ t.theme }}</p>
                </div>
              </div>
            </li>
          </ul>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup>
import { useTutorials, categoryClasses, categoryDot } from "~/composables/useTutorials";
import { readSession } from "~/composables/useSession";

const { categories, canEdit, loading, error, load } = useTutorials();

const modes = [
  { id: "train", label: "Entraînement", icon: "ph:shuffle" },
  { id: "list", label: "Liste", icon: "ph:list-bullets" },
];
const route = useRoute();
const router = useRouter();
const mode = ref(route.query.mode === "list" ? "list" : "train");
watch(mode, m => router.replace({ query: { ...route.query, mode: m } }));

const nonEmptyCategories = computed(() => categories.value.filter(c => c.techniques.length));
const allTechniques = computed(() => nonEmptyCategories.value.flatMap(c => c.techniques));
const categoryOf = t => categories.value.find(c => c.id === t.categoryId);

// Sélection mémorisée sur l'appareil (révision d'un grade précis).
const STORAGE_KEY = "tutorial-selected-categories";
const selected = ref(new Set());
const allSelected = computed(() => nonEmptyCategories.value.every(c => selected.value.has(c.id)));

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify([...selected.value]));
}
function toggleCategory(id) {
  const next = new Set(selected.value);
  if (next.has(id)) {
    if (next.size > 1) next.delete(id); // toujours au moins une catégorie
  } else next.add(id);
  selected.value = next;
  persist();
}
function selectAll() {
  selected.value = new Set(nonEmptyCategories.value.map(c => c.id));
  persist();
}
function restoreSelection() {
  const valid = new Set(nonEmptyCategories.value.map(c => c.id));
  let saved = [];
  try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); } catch { /* ignoré */ }
  const kept = saved.filter(id => valid.has(id));
  selected.value = new Set(kept.length ? kept : valid);
}

// ---------- Entraînement : tirage sans remise ----------
const pool = computed(() => allTechniques.value.filter(t => selected.value.has(t.categoryId)));
const current = ref(null);
const revealed = ref(false);
const remaining = ref(0);
let bag = [];

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function draw() {
  if (!pool.value.length) { current.value = null; return; }
  if (!bag.length) {
    bag = shuffle(pool.value);
    // Pas deux fois la même d'affilée en changeant de tour.
    if (current.value && bag.length > 1 && bag[bag.length - 1].id === current.value.id) {
      [bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]];
    }
  }
  current.value = bag.pop();
  revealed.value = false;
  remaining.value = bag.length;
}
watch(() => pool.value.map(t => t.id).join(","), () => { bag = []; draw(); });

// ---------- Liste ----------
const search = ref("");
const normalize = s => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const filteredCategories = computed(() => {
  const q = normalize(search.value.trim());
  return nonEmptyCategories.value
    .filter(c => selected.value.has(c.id))
    .map(c => ({
      ...c,
      techniques: q ? c.techniques.filter(t => normalize(`${t.name} ${t.theme} ${t.label}`).includes(q)) : c.techniques,
    }))
    .filter(c => c.techniques.length);
});

onMounted(async () => {
  if (!readSession().authenticated) {
    document.location.href = "/";
    return;
  }
  await load();
  restoreSelection();
});
</script>
