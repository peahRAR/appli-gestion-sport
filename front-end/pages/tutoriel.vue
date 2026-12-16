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
      <!-- Onglets : une catégorie à la fois -->
      <div class="mb-5 flex flex-wrap gap-2" role="tablist" aria-label="Catégories">
        <button v-for="c in nonEmptyCategories" :key="c.id" type="button" role="tab" :aria-selected="activeId === c.id"
          class="flex min-h-10 items-center gap-2 rounded-full border px-3 text-sm font-semibold transition"
          :class="activeId === c.id ? categoryClasses(c.color) : 'border-border bg-surface text-text-muted'"
          @click="selectTab(c.id)">
          <span v-if="activeId !== c.id" class="h-3 w-3 rounded-full" :class="categoryDot(c.color)" />
          {{ c.name }}
          <span class="rounded-full bg-black/15 px-1.5 text-xs">{{ c.techniques.length }}</span>
        </button>
      </div>

      <section v-if="active" role="tabpanel">
        <label class="mb-4 flex min-h-11 items-center gap-2 rounded-xl border border-border bg-surface px-3">
          <Icon name="ph:magnifying-glass" class="h-5 w-5 text-text-muted" />
          <input v-model="search" type="search" :placeholder="`Rechercher dans ${active.name}`"
            class="min-w-0 flex-1 bg-transparent py-2 outline-none" />
        </label>
        <p v-if="!visibleTechniques.length" class="text-sm text-text-muted">Aucune technique ne correspond.</p>
        <ul class="grid gap-4 md:grid-cols-2">
          <li v-for="t in visibleTechniques" :key="t.id" class="rounded-2xl border border-border bg-surface p-3">
            <TutorialVideo :youtube-id="t.youtubeId" :start="t.startSeconds" :end="t.endSeconds" :title="t.name" />
            <div class="mt-2 flex items-start gap-2">
              <span v-if="t.label" class="shrink-0 rounded-md border px-1.5 text-xs font-bold leading-5"
                :class="categoryClasses(active.color)">{{ t.label }}</span>
              <div class="min-w-0">
                <p class="font-semibold leading-tight">{{ t.name }}</p>
                <p v-if="t.theme" class="text-xs text-text-muted">{{ t.theme }}</p>
              </div>
            </div>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>

<script setup>
import { useTutorials, categoryClasses, categoryDot } from "~/composables/useTutorials";
import { readSession } from "~/composables/useSession";

const { categories, canEdit, loading, error, load } = useTutorials();
const route = useRoute();
const router = useRouter();

const nonEmptyCategories = computed(() => categories.value.filter(c => c.techniques.length));
const allTechniques = computed(() => nonEmptyCategories.value.flatMap(c => c.techniques));

// Onglet actif : dans l'URL (?cat=) et mémorisé sur l'appareil.
const STORAGE_KEY = "tutorial-active-category";
const activeId = ref(null);
const active = computed(() => nonEmptyCategories.value.find(c => c.id === activeId.value) ?? null);

function selectTab(id) {
  activeId.value = id;
  search.value = "";
  localStorage.setItem(STORAGE_KEY, String(id));
  router.replace({ query: { ...route.query, cat: id } });
}
function restoreTab() {
  const ids = nonEmptyCategories.value.map(c => c.id);
  const wanted = [Number(route.query.cat), Number(localStorage.getItem(STORAGE_KEY))].find(id => ids.includes(id));
  activeId.value = wanted ?? ids[0] ?? null;
}

const search = ref("");
const normalize = s => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const visibleTechniques = computed(() => {
  const list = active.value?.techniques ?? [];
  const q = normalize(search.value.trim());
  return q ? list.filter(t => normalize(`${t.name} ${t.theme} ${t.label}`).includes(q)) : list;
});

onMounted(async () => {
  if (!readSession().authenticated) {
    document.location.href = "/";
    return;
  }
  await load();
  restoreTab();
});
</script>
