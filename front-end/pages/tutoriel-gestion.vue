<template>
  <div class="container mx-auto min-h-screen px-3 py-6 text-text">
    <NuxtLink to="/tutoriel" class="mb-3 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-accent">
      <Icon name="ph:arrow-left" class="h-4 w-4" /> Retour au tutoriel
    </NuxtLink>
    <h1 class="text-2xl font-bold">Gérer le tutoriel</h1>
    <p class="mb-5 text-sm text-text-muted">
      Les vidéos sont des liens YouTube : rien n'est stocké sur le serveur du club. Pour une vidéo filmée au club,
      mets-la d'abord sur YouTube en « Non répertoriée ».
    </p>

    <p v-if="ready && !canEdit" class="rounded-lg bg-surface p-4">
      Cette page est réservée au Super Admin et aux personnes à qui il a donné ce droit.
    </p>
    <p v-else-if="error" class="rounded-md bg-red-600/10 p-3 text-sm text-red-700 dark:text-red-300">{{ error }}</p>

    <template v-else-if="ready">
      <!-- ================= Catégories ================= -->
      <section class="mb-8">
        <h2 class="mb-3 text-lg font-bold">Catégories</h2>
        <ul class="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
          <li v-for="(c, i) in categories" :key="c.id" class="flex items-center gap-2 px-3 py-2">
            <span class="h-4 w-4 shrink-0 rounded-full" :class="categoryDot(c.color)" />
            <span class="min-w-0 flex-1 truncate font-medium">{{ c.name }}
              <span class="text-xs text-text-muted">· {{ c.techniques.length }}</span></span>
            <button type="button" class="icon-btn" :disabled="i === 0 || busy" aria-label="Monter"
              @click="moveCategory(i, -1)"><Icon name="ph:arrow-up" /></button>
            <button type="button" class="icon-btn" :disabled="i === categories.length - 1 || busy" aria-label="Descendre"
              @click="moveCategory(i, 1)"><Icon name="ph:arrow-down" /></button>
            <button type="button" class="icon-btn" aria-label="Modifier" @click="openCategory(c)"><Icon name="ph:pencil-simple" /></button>
          </li>
        </ul>
        <button type="button" class="mt-3 flex min-h-11 items-center gap-1.5 rounded-xl border border-dashed border-border px-4 text-sm font-semibold"
          @click="openCategory(null)">
          <Icon name="ph:plus" class="h-4 w-4" /> Nouvelle catégorie
        </button>
      </section>

      <!-- ================= Techniques ================= -->
      <section>
        <div class="mb-3 flex items-center justify-between gap-2">
          <h2 class="text-lg font-bold">Techniques</h2>
          <button type="button" :disabled="!categories.length"
            class="flex min-h-11 items-center gap-1.5 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg disabled:opacity-50"
            @click="openTechnique(null)">
            <Icon name="ph:plus" class="h-4 w-4" /> Ajouter
          </button>
        </div>
        <p v-if="!categories.length" class="text-sm text-text-muted">Crée d'abord une catégorie.</p>

        <details v-for="c in categories" :key="c.id" class="mb-3 rounded-xl border border-border bg-surface"
          :open="openedCategory === c.id" @toggle="e => e.target.open && (openedCategory = c.id)">
          <summary class="flex min-h-12 cursor-pointer items-center gap-2 px-4 py-2 font-semibold">
            <span class="h-3 w-3 rounded-full" :class="categoryDot(c.color)" /> {{ c.name }}
            <span class="text-xs font-normal text-text-muted">({{ c.techniques.length }})</span>
          </summary>
          <p v-if="!c.techniques.length" class="px-4 pb-3 text-sm text-text-muted">Aucune technique.</p>
          <ul v-else class="divide-y divide-border border-t border-border">
            <li v-for="(t, i) in c.techniques" :key="t.id" class="flex items-center gap-2 px-3 py-2">
              <img :src="`https://i.ytimg.com/vi/${t.youtubeId}/default.jpg`" alt="" loading="lazy"
                class="h-9 w-12 shrink-0 rounded object-cover" />
              <span class="min-w-0 flex-1">
                <span class="block truncate text-sm font-medium"><template v-if="t.label">{{ t.label }}. </template>{{ t.name }}</span>
                <span class="block truncate text-xs text-text-muted">
                  {{ t.theme || "—" }}<template v-if="t.startSeconds != null || t.endSeconds != null">
                    · {{ formatSeconds(t.startSeconds ?? 0) }} → {{ t.endSeconds != null ? formatSeconds(t.endSeconds) : "fin" }}</template>
                </span>
              </span>
              <button type="button" class="icon-btn" :disabled="i === 0 || busy" aria-label="Monter"
                @click="moveTechnique(c, i, -1)"><Icon name="ph:arrow-up" /></button>
              <button type="button" class="icon-btn" :disabled="i === c.techniques.length - 1 || busy" aria-label="Descendre"
                @click="moveTechnique(c, i, 1)"><Icon name="ph:arrow-down" /></button>
              <button type="button" class="icon-btn" aria-label="Modifier" @click="openTechnique(t)"><Icon name="ph:pencil-simple" /></button>
            </li>
          </ul>
        </details>
      </section>
    </template>

    <!-- ================= Fenêtre catégorie ================= -->
    <TheModal :isOpen="!!catForm" :title="catForm?.id ? 'Modifier la catégorie' : 'Nouvelle catégorie'" @close="catForm = null">
      <form v-if="catForm" class="space-y-4" @submit.prevent="saveCategory">
        <label class="block">
          <span class="mb-1 block text-sm font-semibold">Nom</span>
          <input v-model="catForm.name" required maxlength="80" class="field" placeholder="ex. Grade bleu" />
        </label>
        <fieldset>
          <legend class="mb-1 text-sm font-semibold">Couleur</legend>
          <div class="flex flex-wrap gap-2">
            <button v-for="(c, key) in CATEGORY_COLORS" :key="key" type="button" :aria-pressed="catForm.color === key"
              :aria-label="c.label" :title="c.label"
              class="h-10 w-10 rounded-full ring-offset-2 ring-offset-surface" :class="[c.dot, catForm.color === key ? 'ring-2 ring-accent' : '']"
              @click="catForm.color = catForm.color === key ? null : key" />
          </div>
        </fieldset>
        <p v-if="formError" class="text-sm text-red-600">{{ formError }}</p>
        <div class="flex flex-col gap-2">
          <button type="submit" :disabled="busy" class="min-h-11 rounded-xl bg-accent font-semibold text-accent-fg disabled:opacity-50">Enregistrer</button>
          <button v-if="catForm.id" type="button" :disabled="busy"
            class="min-h-11 rounded-xl border border-red-600 font-semibold text-red-600 disabled:opacity-50"
            @click="deleteCategory">Supprimer la catégorie</button>
        </div>
      </form>
    </TheModal>

    <!-- ================= Fenêtre technique ================= -->
    <TheModal :isOpen="!!techForm" :title="techForm?.id ? 'Modifier la technique' : 'Nouvelle technique'" @close="closeTechnique">
      <form v-if="techForm" class="space-y-4" @submit.prevent="saveTechnique">
        <label class="block">
          <span class="mb-1 block text-sm font-semibold">Catégorie</span>
          <select v-model.number="techForm.categoryId" required class="field">
            <option v-for="c in categories" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
        </label>
        <label class="block">
          <span class="mb-1 block text-sm font-semibold">Nom de la technique</span>
          <input v-model="techForm.name" required maxlength="200" class="field" />
        </label>
        <div class="grid grid-cols-3 gap-3">
          <label class="col-span-2 block">
            <span class="mb-1 block text-sm font-semibold">Thème <span class="font-normal text-text-muted">(facultatif)</span></span>
            <input v-model="techForm.theme" maxlength="80" list="tutorial-themes" class="field" placeholder="ex. Garde" />
            <datalist id="tutorial-themes"><option v-for="th in themes" :key="th" :value="th" /></datalist>
          </label>
          <label class="block">
            <span class="mb-1 block text-sm font-semibold">N°</span>
            <input v-model="techForm.label" maxlength="20" class="field" placeholder="3.1" />
          </label>
        </div>
        <label class="block">
          <span class="mb-1 block text-sm font-semibold">Lien YouTube</span>
          <input v-model="techForm.video" required inputmode="url" class="field" placeholder="https://youtu.be/…"
            @change="onVideoChange" />
        </label>

        <!-- Lecteur complet pour repérer le début et la fin de la technique -->
        <div v-if="previewId">
          <TutorialVideo ref="previewPlayer" :key="previewId" :youtube-id="previewId" free title="Aperçu" />
          <p class="mt-2 text-xs text-text-muted">
            Lance la vidéo, mets-la en pause là où la technique commence puis appuie sur « Début ici » ; pareil pour la fin.
            L'intro et l'outro ne seront jamais lues, même en boucle.
          </p>
        </div>
        <p v-else-if="techForm.video" class="text-sm text-red-600">Lien YouTube non reconnu.</p>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="mb-1 block text-sm font-semibold" for="tut-start">Début</label>
            <input id="tut-start" v-model="techForm.start" inputmode="numeric" class="field" placeholder="0:00" />
            <button v-if="previewId" type="button" class="mt-1 min-h-10 w-full rounded-lg border border-border bg-surface-2 text-xs font-semibold"
              @click="captureTime('start')">Début ici</button>
          </div>
          <div>
            <label class="mb-1 block text-sm font-semibold" for="tut-end">Fin</label>
            <input id="tut-end" v-model="techForm.end" inputmode="numeric" class="field" placeholder="fin de la vidéo" />
            <button v-if="previewId" type="button" class="mt-1 min-h-10 w-full rounded-lg border border-border bg-surface-2 text-xs font-semibold"
              @click="captureTime('end')">Fin ici</button>
          </div>
        </div>

        <p v-if="formError" class="text-sm text-red-600">{{ formError }}</p>
        <div class="flex flex-col gap-2">
          <button type="submit" :disabled="busy" class="min-h-11 rounded-xl bg-accent font-semibold text-accent-fg disabled:opacity-50">Enregistrer</button>
          <button v-if="techForm.id" type="button" :disabled="busy"
            class="min-h-11 rounded-xl border border-red-600 font-semibold text-red-600 disabled:opacity-50"
            @click="deleteTechnique">Supprimer la technique</button>
        </div>
      </form>
    </TheModal>
  </div>
</template>

<script setup>
import {
  useTutorials, CATEGORY_COLORS, categoryDot, formatSeconds, parseSeconds,
} from "~/composables/useTutorials";
import { readSession } from "~/composables/useSession";
import { useToast } from "~/composables/useToast";

const { categories, canEdit, error, load, send } = useTutorials();
const { show } = useToast();
const ready = ref(false);
const busy = ref(false);
const formError = ref("");
const openedCategory = ref(null);

const themes = computed(() =>
  [...new Set(categories.value.flatMap(c => c.techniques.map(t => t.theme)).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr")),
);

async function run(fn, success) {
  busy.value = true;
  formError.value = "";
  try {
    await fn();
    if (success) show(success);
    return true;
  } catch (e) {
    formError.value = e.message;
    show(e.message, "error", 4000);
    return false;
  } finally {
    busy.value = false;
  }
}

// ---------- Catégories ----------
const catForm = ref(null);
function openCategory(c) {
  formError.value = "";
  catForm.value = c ? { id: c.id, name: c.name, color: c.color } : { id: null, name: "", color: null };
}
async function saveCategory() {
  const { id, name, color } = catForm.value;
  const ok = await run(async () => {
    if (id) await send("PATCH", `/categories/${id}`, { name, color });
    else await send("POST", "/categories", { name, color });
    await load();
  }, "Catégorie enregistrée");
  if (ok) catForm.value = null;
}
async function deleteCategory() {
  if (!(await useDialog().confirm(`Supprimer la catégorie « ${catForm.value.name} » ?`, { danger: true, confirmLabel: "Supprimer" }))) return;
  const ok = await run(async () => {
    await send("DELETE", `/categories/${catForm.value.id}`);
    await load();
  }, "Catégorie supprimée");
  if (ok) catForm.value = null;
}
async function moveCategory(i, dir) {
  const ids = categories.value.map(c => c.id);
  [ids[i], ids[i + dir]] = [ids[i + dir], ids[i]];
  await run(async () => {
    await send("PUT", "/categories/order", { ids });
    await load();
  });
}

// ---------- Techniques ----------
const techForm = ref(null);
const previewPlayer = ref(null);

function extractYoutubeId(input) {
  const raw = (input || "").trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return raw;
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    const host = url.hostname.replace(/^(www\.|m\.|music\.)/, "");
    let id = null;
    if (host === "youtu.be") id = url.pathname.split("/")[1];
    else if (host === "youtube.com" || host === "youtube-nocookie.com") {
      id = url.pathname === "/watch" ? url.searchParams.get("v") : /^\/(?:shorts|embed|live|v)\/([^/?#]+)/.exec(url.pathname)?.[1];
    }
    return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}
const previewId = computed(() => (techForm.value ? extractYoutubeId(techForm.value.video) : null));

function openTechnique(t) {
  formError.value = "";
  techForm.value = t
    ? {
        id: t.id, categoryId: t.categoryId, name: t.name, theme: t.theme || "", label: t.label || "",
        video: `https://youtu.be/${t.youtubeId}`,
        start: t.startSeconds != null ? formatSeconds(t.startSeconds) : "",
        end: t.endSeconds != null ? formatSeconds(t.endSeconds) : "",
      }
    : { id: null, categoryId: openedCategory.value ?? categories.value[0]?.id, name: "", theme: "", label: "", video: "", start: "", end: "" };
}
function closeTechnique() {
  techForm.value = null;
}
function onVideoChange() {
  // Un lien copié à un instant précis (?t=…) pré-remplit le début.
  try {
    const url = new URL(techForm.value.video.trim());
    const t = url.searchParams.get("t") ?? url.searchParams.get("start");
    if (t && !techForm.value.start && /^\d+s?$/.test(t)) techForm.value.start = formatSeconds(parseInt(t, 10));
  } catch { /* pas une URL complète */ }
}
function captureTime(which) {
  const t = previewPlayer.value?.currentTime();
  if (t == null) {
    formError.value = "Lance d'abord la vidéo.";
    return;
  }
  techForm.value[which] = formatSeconds(which === "start" ? Math.floor(t) : Math.ceil(t));
}

async function saveTechnique() {
  const f = techForm.value;
  const startSeconds = parseSeconds(f.start);
  const endSeconds = parseSeconds(f.end);
  if (Number.isNaN(startSeconds) || Number.isNaN(endSeconds)) {
    formError.value = "Temps invalide : écris par exemple 0:13 ou 13.";
    return;
  }
  if (startSeconds != null && endSeconds != null && endSeconds <= startSeconds) {
    formError.value = "La fin doit être après le début.";
    return;
  }
  const body = {
    categoryId: f.categoryId, name: f.name, theme: f.theme, label: f.label, video: f.video,
    startSeconds, endSeconds,
  };
  const ok = await run(async () => {
    if (f.id) await send("PATCH", `/techniques/${f.id}`, body);
    else await send("POST", "/techniques", body);
    openedCategory.value = f.categoryId;
    await load();
  }, "Technique enregistrée");
  if (ok) techForm.value = null;
}
async function deleteTechnique() {
  if (!(await useDialog().confirm(`Supprimer « ${techForm.value.name} » ?`, { danger: true, confirmLabel: "Supprimer" }))) return;
  const ok = await run(async () => {
    await send("DELETE", `/techniques/${techForm.value.id}`);
    await load();
  }, "Technique supprimée");
  if (ok) techForm.value = null;
}
async function moveTechnique(c, i, dir) {
  const ids = c.techniques.map(t => t.id);
  [ids[i], ids[i + dir]] = [ids[i + dir], ids[i]];
  await run(async () => {
    await send("PUT", `/categories/${c.id}/order`, { ids });
    await load();
  });
}

onMounted(async () => {
  if (!readSession().authenticated) {
    document.location.href = "/";
    return;
  }
  await load();
  openedCategory.value = categories.value[0]?.id ?? null;
  ready.value = true;
});
</script>

<style scoped>
@reference "../assets/main.css";
.icon-btn {
  @apply flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-lg text-text-muted hover:bg-surface-2 disabled:opacity-30;
}
.field {
  @apply min-h-11 w-full rounded-lg border border-border bg-bg px-3 text-text;
}
</style>
