<template>
  <div>
    <p v-if="events.length === 0" class="py-6 text-center text-sm text-text-muted">Aucun cours à venir.</p>

    <ul v-else class="flex flex-col gap-3">
      <li v-for="event in events" :key="event.id" class="rounded-xl border border-border bg-surface p-3">
        <div class="flex gap-3">
          <!-- Date -->
          <div class="flex w-14 shrink-0 flex-col items-center justify-center rounded-lg bg-bg py-1 text-center">
            <span class="text-xs font-semibold uppercase text-text-muted">{{ dayName(event.date_event) }}</span>
            <span class="text-xl font-bold leading-tight">{{ dayNumber(event.date_event) }}</span>
            <span class="text-xs uppercase text-text-muted">{{ monthName(event.date_event) }}</span>
          </div>

          <div class="min-w-0 flex-1">
            <p class="truncate font-bold uppercase">{{ event.name_event }}</p>
            <p class="text-sm text-text-muted">
              {{ time(event.date_event) }} · {{ event.coach }}
            </p>
            <p class="mt-1 flex flex-wrap items-center gap-1.5">
              <span class="ui-chip" :class="statusChip(event).cls">
                <Icon :name="statusChip(event).icon" aria-hidden="true" />
                {{ statusChip(event).label }}
              </span>
              <span class="ui-chip bg-bg text-text-muted">
                <Icon name="ph:users" aria-hidden="true" />
                {{ registered(event) }}/{{ event.totalPlaces }}
              </span>
            </p>
          </div>
        </div>

        <div class="mt-3 flex items-center gap-2 border-t border-border pt-3">
          <button type="button" class="ui-btn ui-btn-secondary flex-1 px-2" :disabled="loadingId === event.id"
            @click="onToggleVisibility(event)">
            <Icon :name="status(event) === 'visible' ? 'ph:eye-slash' : 'ph:eye'" aria-hidden="true" />
            {{ status(event) === 'visible' ? 'Masquer' : 'Publier maintenant' }}
          </button>
          <button type="button" class="ui-icon-btn" aria-label="Modifier le cours" title="Modifier"
            @click="$emit('edit-event', event)">
            <Icon name="ph:pencil-simple" class="h-5 w-5" aria-hidden="true" />
          </button>
          <button type="button" class="ui-icon-btn" aria-label="Dupliquer la semaine suivante"
            title="Dupliquer (semaine suivante)" @click="$emit('duplicate-event', event)">
            <Icon name="ph:copy" class="h-5 w-5" aria-hidden="true" />
          </button>
          <button type="button" class="ui-icon-btn ui-icon-btn-danger" aria-label="Supprimer le cours" title="Supprimer"
            @click="pendingDelete = event">
            <Icon name="ph:trash" class="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </li>
    </ul>

    <TheModal :isOpen="!!pendingDelete" title="Supprimer le cours ?" @close="pendingDelete = null">
      <div v-if="pendingDelete" class="space-y-4 text-sm">
        <p>
          <strong class="uppercase">{{ pendingDelete.name_event }}</strong> du {{ fullDate(pendingDelete.date_event) }}
          sera supprimé<template v-if="registered(pendingDelete) > 0">, avec ses
            <strong>{{ registered(pendingDelete) }} inscription{{ registered(pendingDelete) > 1 ? 's' : '' }}</strong></template>.
        </p>
        <div class="flex gap-2">
          <button type="button" class="ui-btn ui-btn-secondary flex-1" @click="pendingDelete = null">Annuler</button>
          <button type="button" class="ui-btn ui-btn-danger flex-1" @click="confirmDelete">Supprimer</button>
        </div>
      </div>
    </TheModal>
  </div>
</template>

<script>
import { describePublication, publicationStatus } from "~/composables/usePublication";
import { useToast } from "~/composables/useToast";

export default {
  props: {
    events: { type: Array, required: true },
    baseUrl: { type: String, required: true },
  },
  emits: ["edit-event", "delete-event", "duplicate-event"],
  data() {
    return { loadingId: null, pendingDelete: null };
  },
  methods: {
    status(ev) {
      return publicationStatus(ev);
    },
    statusChip(ev) {
      const s = this.status(ev);
      if (s === "visible") return { label: "Visible", icon: "ph:eye", cls: "bg-green-600/15 text-green-800 dark:text-green-300" };
      if (s === "scheduled") return { label: `Publié ${describePublication(ev.publishAt)}`, icon: "ph:clock", cls: "bg-accent/15 text-accent" };
      return { label: "Masqué", icon: "ph:eye-slash", cls: "bg-bg text-text-muted" };
    },
    registered(ev) {
      return Math.max(0, (ev.totalPlaces ?? 0) - (ev.places ?? 0));
    },
    dayName(d) { return new Date(d).toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", ""); },
    dayNumber(d) { return new Date(d).getDate(); },
    monthName(d) { return new Date(d).toLocaleDateString("fr-FR", { month: "short" }).replace(".", ""); },
    time(d) { return new Date(d).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }); },
    fullDate(d) {
      return new Date(d).toLocaleString("fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
    },

    async onToggleVisibility(event) {
      const next = this.status(event) !== "visible";
      this.loadingId = event.id;
      try {
        const res = await fetch(`${this.baseUrl}/events/${event.id}/visibility`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
          },
          body: JSON.stringify({ is_visible: next }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const saved = await res.json().catch(() => null);
        event.isVisible = typeof saved?.isVisible === "boolean" ? saved.isVisible : next;
        event.publishAt = saved?.publishAt ?? null;
        useToast().show(next ? "Cours publié." : "Cours masqué.");
      } catch (e) {
        console.error("Maj visibilité échouée :", e);
        useToast().show("Impossible de changer la visibilité. Réessaie.", "error", 4000);
      } finally {
        this.loadingId = null;
      }
    },
    confirmDelete() {
      this.$emit("delete-event", this.pendingDelete.id);
      this.pendingDelete = null;
    },
  },
};
</script>
