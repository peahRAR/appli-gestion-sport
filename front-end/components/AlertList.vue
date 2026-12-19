<template>
  <div>
    <p v-if="alerts.length === 0" class="py-4 text-center text-sm text-text-muted">Aucune alerte en cours.</p>
    <ul v-else class="flex flex-col gap-2">
      <li v-for="alert in alerts" :key="alert.id"
        class="flex items-start gap-3 rounded-xl border border-border bg-surface p-3">
        <div class="min-w-0 flex-1">
          <p class="font-bold">{{ alert.titre }}</p>
          <p v-if="alert.contenu" class="line-clamp-2 text-sm text-text-muted">{{ alert.contenu }}</p>
          <p class="mt-1 text-xs text-text-muted">Jusqu'au {{ formatAlertDate(alert.dateFin) }}</p>
        </div>
        <button type="button" class="ui-icon-btn" :aria-label="`Modifier l'alerte ${alert.titre}`"
          @click="$emit('edit-alert', alert)">
          <Icon name="ph:pencil-simple" class="h-5 w-5" aria-hidden="true" />
        </button>
        <button type="button" class="ui-icon-btn ui-icon-btn-danger" :aria-label="`Supprimer l'alerte ${alert.titre}`"
          @click="confirmDelete(alert)">
          <Icon name="ph:trash" class="h-5 w-5" aria-hidden="true" />
        </button>
      </li>
    </ul>
  </div>
</template>

<script>
import { formatDate } from "~/composables/useDateFormat";
import { useDialog } from "~/composables/useDialog";

export default {
  props: { alerts: { type: Array, required: true } },
  emits: ["delete-alert", "edit-alert"],
  methods: {
    async confirmDelete(alert) {
      const ok = await useDialog().confirm(`Supprimer l'alerte « ${alert.titre} » ?`, { danger: true, confirmLabel: "Supprimer" });
      if (ok) this.$emit("delete-alert", alert.id);
    },
    // Lecture à l'heure locale (voir AddAlertForm.vue) : même jour affiché et modifié.
    formatAlertDate(date) {
      return formatDate(date ? new Date(date) : null);
    },
  },
};
</script>
