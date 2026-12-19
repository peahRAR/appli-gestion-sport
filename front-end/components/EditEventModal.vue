<!-- EditEventModal.vue -->
<template>
  <TheModal :isOpen="isOpen" @close="close" title="Modifier le cours">
    <form v-if="form" class="flex flex-col gap-4" @submit.prevent="save">
      <div>
        <label for="edit-title" class="ui-label">Titre du cours</label>
        <input id="edit-title" v-model.trim="form.name_event" type="text" required class="ui-input" />
      </div>
      <div>
        <label for="edit-coach" class="ui-label">Coach</label>
        <input id="edit-coach" v-model.trim="form.coach" type="text" required class="ui-input" />
      </div>
      <div>
        <label for="edit-date" class="ui-label">Début</label>
        <input id="edit-date" v-model="form.date_local" type="datetime-local" required class="ui-input" />
      </div>
      <div class="grid grid-cols-2 gap-3">
        <div>
          <label for="edit-duration" class="ui-label">Durée (min)</label>
          <input id="edit-duration" v-model.number="form.duration" type="number" min="1" inputmode="numeric" required
            class="ui-input" />
        </div>
        <div>
          <label for="edit-places" class="ui-label">Places</label>
          <input id="edit-places" v-model.number="form.totalPlaces" type="number" min="1" inputmode="numeric" required
            class="ui-input" />
        </div>
      </div>
      <div>
        <label for="edit-overview" class="ui-label">Description <span class="font-normal text-text-muted">(facultatif)</span></label>
        <textarea id="edit-overview" v-model="form.overview" rows="2" class="ui-input"></textarea>
      </div>

      <CoursePublicationField v-model:visible="form.isVisible" v-model:publish-at="form.publishAt"
        :course-start="startIso" @mode="mode = $event" />

      <div class="flex gap-2">
        <button type="button" class="ui-btn ui-btn-secondary flex-1" @click="close">Annuler</button>
        <button type="submit" class="ui-btn ui-btn-primary flex-1" :disabled="!!error">Enregistrer</button>
      </div>
    </form>
  </TheModal>
</template>

<script>
import { toLocalInput, fromLocalInput } from "~/composables/usePublication";

export default {
  props: {
    isOpen: Boolean,
    event: Object,
  },
  emits: ["close", "save-changes"],
  data() {
    return { form: null, mode: "visible" };
  },
  computed: {
    startIso() {
      return this.form ? fromLocalInput(this.form.date_local) : null;
    },
    error() {
      if (!this.form) return "";
      if (this.mode === "scheduled" && !this.form.publishAt) return "Choisis la date de publication.";
      if (!this.form.isVisible && this.form.publishAt && this.startIso
        && new Date(this.form.publishAt) >= new Date(this.startIso)) {
        return "La publication doit avoir lieu avant le début du cours.";
      }
      return "";
    },
  },
  watch: {
    // Copie de travail : rien n'est modifié dans la liste tant qu'on n'a pas enregistré.
    isOpen: {
      immediate: true,
      handler(open) {
        if (!open || !this.event?.id) return;
        const ev = this.event;
        const d = ev.duration || {};
        const minutes = typeof d === "object" ? (d.hours || 0) * 60 + (d.minutes || 0) : parseInt(d, 10) || 0;
        this.form = {
          name_event: ev.name_event || "",
          coach: ev.coach || "",
          overview: ev.overview || "",
          date_local: toLocalInput(ev.date_event),
          duration: minutes,
          totalPlaces: ev.totalPlaces,
          isVisible: ev.isVisible !== false,
          publishAt: ev.publishAt || null,
        };
      },
    },
  },
  methods: {
    close() {
      this.$emit("close");
    },
    save() {
      if (this.error) return;
      const f = this.form;
      this.$emit("save-changes", this.event.id, {
        name_event: f.name_event,
        coach: f.coach,
        overview: f.overview,
        date_event: this.startIso,
        duration: String(f.duration),
        totalPlaces: f.totalPlaces,
        isVisible: f.isVisible,
        publishAt: f.isVisible ? null : f.publishAt,
      });
    },
  },
};
</script>
