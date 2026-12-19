<template>
  <form class="flex flex-col gap-4" @submit.prevent="submitForm">
    <div>
      <label for="course-title" class="ui-label">Titre du cours</label>
      <input id="course-title" v-model.trim="course.name_event" type="text" required class="ui-input"
        placeholder="Ex. MMA adultes" />
    </div>
    <div>
      <label for="course-coach" class="ui-label">Coach</label>
      <input id="course-coach" v-model.trim="course.coach" type="text" required class="ui-input" />
    </div>
    <div>
      <label for="course-date" class="ui-label">Début</label>
      <input id="course-date" v-model="course.date_local" type="datetime-local" required class="ui-input" />
    </div>
    <div class="grid grid-cols-2 gap-3">
      <div>
        <label for="course-duration" class="ui-label">Durée (min)</label>
        <input id="course-duration" v-model.number="course.duration" type="number" min="1" inputmode="numeric"
          required class="ui-input" />
      </div>
      <div>
        <label for="course-places" class="ui-label">Places</label>
        <input id="course-places" v-model.number="course.totalPlaces" type="number" min="1" inputmode="numeric"
          required class="ui-input" />
      </div>
    </div>
    <div>
      <label for="course-overview" class="ui-label">Description <span class="font-normal text-text-muted">(facultatif)</span></label>
      <textarea id="course-overview" v-model="course.overview" rows="2" class="ui-input"></textarea>
    </div>

    <CoursePublicationField v-model:visible="course.isVisible" v-model:publish-at="course.publishAt"
      :course-start="startIso" @mode="publicationMode = $event" />

    <!-- Les erreurs de publication sont déjà affichées sous le champ de date. -->
    <button type="submit" class="ui-btn ui-btn-primary w-full" :disabled="busy || !!error">
      <Icon name="ph:plus-bold" aria-hidden="true" />
      {{ submitLabel }}
    </button>
  </form>
</template>

<script>
import { toLocalInput, fromLocalInput } from "~/composables/usePublication";

const empty = () => ({
  name_event: "",
  overview: "",
  coach: "",
  date_local: "",
  duration: null,
  totalPlaces: null,
  isVisible: true,
  publishAt: null,
});

export default {
  props: { busy: { type: Boolean, default: false } },
  emits: ["create"],
  data() {
    return { course: empty(), publicationMode: "visible" };
  },
  computed: {
    startIso() {
      return fromLocalInput(this.course.date_local);
    },
    submitLabel() {
      if (this.course.isVisible) return "Créer et publier";
      return this.course.publishAt ? "Créer et programmer" : "Créer (masqué)";
    },
    error() {
      if (this.publicationMode === "scheduled" && !this.course.publishAt) {
        return "Choisis la date de publication.";
      }
      if (!this.course.isVisible && this.course.publishAt && this.startIso
        && new Date(this.course.publishAt) >= new Date(this.startIso)) {
        return "La publication doit avoir lieu avant le début du cours.";
      }
      return "";
    },
  },
  methods: {
    submitForm() {
      if (this.error) return;
      const c = this.course;
      this.$emit("create", {
        name_event: c.name_event,
        overview: c.overview,
        coach: c.coach,
        date_event: this.startIso,
        duration: String(c.duration),
        totalPlaces: c.totalPlaces,
        places: c.totalPlaces,
        isVisible: c.isVisible,
        publishAt: c.isVisible ? null : c.publishAt,
      });
    },
    reset() {
      this.course = empty();
    },
    // Pré-remplit le formulaire à partir d'un cours existant, une semaine plus tard.
    prefillFrom(ev) {
      const start = new Date(ev.date_event);
      start.setDate(start.getDate() + 7);
      const d = ev.duration || {};
      const minutes = typeof d === "object" ? (d.hours || 0) * 60 + (d.minutes || 0) : parseInt(d, 10) || null;
      this.course = {
        ...empty(),
        name_event: ev.name_event || "",
        overview: ev.overview || "",
        coach: ev.coach || "",
        date_local: toLocalInput(start.toISOString()),
        duration: minutes,
        totalPlaces: ev.totalPlaces ?? null,
      };
    },
  },
};
</script>
