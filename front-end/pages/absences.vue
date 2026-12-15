<template>
  <div class="container mx-auto min-h-screen px-3 py-6 text-text">
    <h1 class="mb-1 text-2xl font-bold">Absences non prévenues</h1>
    <p class="mb-4 text-sm text-text-muted">
      Cours des 7 derniers jours. Signaler un inscrit absent lui donne un avertissement (une seule fois par cours).
    </p>

    <p v-if="report && !report.canMarkAbsence" class="rounded-lg bg-surface p-4">
      Cette page est réservée au Super Admin et aux personnes à qui il a donné ce droit.
    </p>

    <template v-else>
      <p v-if="loading" class="text-sm text-text-muted">Chargement…</p>
      <p v-else-if="error" class="rounded-md bg-red-600/10 p-3 text-sm text-red-700 dark:text-red-300">{{ error }}</p>
      <p v-else-if="courses.length === 0" class="rounded-lg bg-surface p-4 text-sm text-text-muted">
        Aucun cours ces 7 derniers jours.
      </p>

      <details v-for="(course, i) in courses" :key="course.id" class="mb-3 rounded-xl border border-border bg-surface"
        :open="i === 0">
        <summary class="flex min-h-14 cursor-pointer items-center justify-between gap-2 px-4 py-3">
          <span>
            <span class="block font-semibold uppercase">{{ course.name_event }}</span>
            <span class="block text-sm text-text-muted">{{ formatDayTime(course.date_event) }} · {{ course.coach }}</span>
          </span>
          <span class="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-xs">
            {{ course.participants.length }} inscrit{{ course.participants.length > 1 ? "s" : "" }}
          </span>
        </summary>

        <p v-if="!course.participants.length" class="px-4 pb-4 text-sm text-text-muted">Personne n'était inscrit.</p>
        <ul v-else class="divide-y divide-border border-t border-border">
          <li v-for="p in course.participants" :key="p.id" class="flex items-center justify-between gap-3 px-4 py-2">
            <span class="flex min-w-0 items-center gap-3">
              <img v-if="p.avatar" :src="p.avatar" alt="" loading="lazy"
                class="h-11 w-11 shrink-0 rounded-full bg-surface-2 object-cover" />
              <span v-else class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-text-muted">
                <Icon name="ph:user" class="h-6 w-6" />
              </span>
              <span class="min-w-0 truncate font-medium capitalize">{{ p.firstname }} {{ p.name }}</span>
            </span>
            <span v-if="p.markedAbsent" class="shrink-0 text-sm font-semibold text-red-600">❌ Absence signalée</span>
            <button v-else type="button"
              class="min-h-11 shrink-0 rounded-md bg-red-600 px-3 text-sm font-semibold text-white disabled:opacity-50"
              :disabled="busyKey === `${course.id}:${p.id}`" @click="askConfirm(course, p)">
              Absent
            </button>
          </li>
        </ul>
      </details>
    </template>

    <TheModal :isOpen="!!pending" title="Confirmer l'absence" @close="pending = null">
      <div v-if="pending" class="space-y-4 text-sm">
        <img v-if="pending.person.avatar" :src="pending.person.avatar" alt=""
          class="mx-auto h-32 w-32 rounded-full bg-surface-2 object-cover" />
        <p>
          <strong class="capitalize">{{ pending.person.firstname }} {{ pending.person.name }}</strong>
          était inscrit au cours « {{ pending.course.name_event }} » du {{ formatDayTime(pending.course.date_event) }}
          et n'est pas venu sans se désinscrire ?
        </p>
        <p class="font-medium text-red-600">Un avertissement lui sera donné. Ce n'est pas annulable.</p>
        <div class="flex flex-col gap-2 sm:flex-row-reverse">
          <button type="button" class="min-h-11 flex-1 rounded-md bg-surface-2 border border-border font-semibold"
            @click="pending = null">Annuler</button>
          <button type="button" class="min-h-11 flex-1 rounded-md bg-red-600 font-semibold text-white"
            @click="confirmAbsence">Oui, signaler l'absence</button>
        </div>
      </div>
    </TheModal>

    <TheModal :isOpen="!!message" title="Absence" @close="message = ''">
      <p>{{ message }}</p>
    </TheModal>
  </div>
</template>

<script setup>
import { useDiscipline, formatDay, formatDayTime } from "~/composables/useDiscipline";

const { report, refresh } = useDiscipline();
const config = useRuntimeConfig();
const courses = ref([]);
const loading = ref(true);
const error = ref("");
const pending = ref(null);
const busyKey = ref("");
const message = ref("");

const headers = () => ({ Authorization: `Bearer ${localStorage.getItem("accessToken")}` });

async function load() {
  loading.value = true;
  error.value = "";
  try {
    const res = await fetch(`${config.public.siteUrl}/lists-members/absences/recent`, { headers: headers() });
    if (res.status === 403) {
      courses.value = [];
      return;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    courses.value = await res.json();
  } catch (e) {
    console.error(e);
    error.value = "Impossible de charger les cours. Réessaie plus tard.";
  } finally {
    loading.value = false;
  }
}

function askConfirm(course, person) {
  pending.value = { course, person };
}

async function confirmAbsence() {
  const { course, person } = pending.value;
  pending.value = null;
  busyKey.value = `${course.id}:${person.id}`;
  try {
    const res = await fetch(`${config.public.siteUrl}/lists-members/${course.id}/${person.id}/no-show`, {
      method: "POST",
      headers: headers(),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.message || `HTTP ${res.status}`);
    person.markedAbsent = true;
    const name = `${person.firstname} ${person.name}`;
    message.value =
      body.kind === "blocked" ? `Absence signalée. ${name} récidive pendant sa pénalité : compte bloqué jusqu'au ${formatDay(body.blockedUntil)}.`
      : body.kind === "penalty" ? `Absence signalée. C'est le ${body.strikesAfter}e avertissement de ${name} : pénalisé jusqu'au ${formatDay(body.penaltyUntil)}.`
      : `Absence signalée. ${name} a maintenant ${body.strikesAfter}/3 avertissements.`;
  } catch (e) {
    message.value = `Échec : ${e.message}`;
  } finally {
    busyKey.value = "";
  }
}

onMounted(async () => {
  await refresh();
  if (report.value?.canMarkAbsence) await load();
  else loading.value = false;
});
</script>
