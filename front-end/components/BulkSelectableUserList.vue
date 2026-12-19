<template>
  <section>
    <p v-if="users.length === 0" class="py-4 text-center text-sm text-text-muted">
      {{ emptyText }}
    </p>

    <template v-else>
      <!-- Tout sélectionner : porte sur TOUTE la liste, pas seulement la page affichée -->
      <label class="mb-2 flex min-h-11 cursor-pointer items-center gap-3 rounded-lg bg-bg px-3 py-2">
        <input
          type="checkbox"
          class="h-5 w-5 accent-blue-600"
          :checked="allSelected"
          :indeterminate.prop="someSelected && !allSelected"
          @change="toggleAll"
        />
        <span class="text-sm font-medium">
          {{ allSelected ? "Tout désélectionner" : `Tout sélectionner (${users.length})` }}
        </span>
      </label>

      <ul class="divide-y divide-border">
        <li v-for="user in paginatedUsers" :key="user.id" class="flex flex-col gap-2 py-3">
          <label class="flex min-w-0 cursor-pointer items-center gap-3 px-1">
            <input
              type="checkbox"
              class="h-5 w-5 shrink-0 accent-blue-600"
              :checked="selectedIds.includes(user.id)"
              @change="toggle(user.id)"
            />
            <img v-if="user.avatar" :src="user.avatar" alt="" loading="lazy" class="h-10 w-10 shrink-0 rounded-full object-cover" />
            <span v-else class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-bg text-text-muted">
              <Icon name="ph:user" aria-hidden="true" />
            </span>
            <span class="min-w-0">
              <span class="block truncate font-semibold capitalize text-text">
                {{ [user.firstname, user.name].filter(Boolean).join(" ") || user.email || "Sans nom" }}
              </span>
              <span v-if="$slots.details" class="block text-xs text-text-muted">
                <slot name="details" :user="user" />
              </span>
            </span>
          </label>
          <div class="flex gap-2 pl-9">
            <button
              type="button"
              class="ui-btn flex-1 bg-green-600 px-3 text-white hover:bg-green-700"
              :aria-label="`${reactivateLabel} ${user.firstname || ''} ${user.name || ''}`"
              @click="$emit('reactivate', user)"
            >
              {{ reactivateLabel }}
            </button>
            <button
              v-if="canDelete"
              type="button"
              class="ui-icon-btn ui-icon-btn-danger"
              :aria-label="`Supprimer ${user.firstname || ''} ${user.name || ''}`"
              @click="confirmSingleDelete(user)"
            >
              <Icon name="ph:trash" class="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </li>
      </ul>

      <nav v-if="totalPages > 1" class="mt-3 flex items-center justify-center gap-4" aria-label="Pagination">
        <button
          type="button"
          class="ui-btn ui-btn-secondary"
          :disabled="currentPage === 1"
          @click="currentPage--"
        >
          ← Préc.
        </button>
        <span class="text-sm">{{ currentPage }}/{{ totalPages }}</span>
        <button
          type="button"
          class="ui-btn ui-btn-secondary"
          :disabled="currentPage === totalPages"
          @click="currentPage++"
        >
          Suiv. →
        </button>
      </nav>
    </template>

    <!-- Barre d'actions groupées, collée en bas de l'écran (usage mobile) -->
    <Teleport to="body">
      <transition name="bulkbar">
        <div
          v-if="selectedIds.length > 0"
          class="fixed inset-x-0 bottom-0 z-[45] border-t border-border bg-surface px-3 pt-3 shadow-[0_-4px_16px_rgba(0,0,0,0.25)]"
          style="padding-bottom: max(0.75rem, env(safe-area-inset-bottom))"
        >
          <p class="mb-2 text-center text-sm font-medium">
            {{ selectedIds.length }} sélectionné{{ selectedIds.length > 1 ? "s" : "" }} — {{ title }}
          </p>
          <div class="flex gap-2">
            <button
              type="button"
              class="min-h-11 flex-1 rounded-md bg-surface-2 px-3 text-sm font-medium"
              @click="clearSelection"
            >
              Annuler
            </button>
            <button
              type="button"
              class="min-h-11 flex-1 rounded-md bg-green-600 px-3 text-sm font-medium text-white disabled:opacity-50"
              :disabled="busy"
              @click="emitBulk('bulk-reactivate')"
            >
              {{ reactivateLabel }} ({{ selectedIds.length }})
            </button>
            <button
              v-if="canDelete"
              type="button"
              class="min-h-11 flex-1 rounded-md bg-red-600 px-3 text-sm font-medium text-white disabled:opacity-50"
              :disabled="busy"
              @click="openBulkDelete"
            >
              Supprimer ({{ selectedIds.length }})
            </button>
          </div>
        </div>
      </transition>
    </Teleport>

    <!-- Confirmation renforcée : il faut recopier le nombre de comptes -->
    <TheModal :isOpen="showConfirm" title="Suppression définitive" @close="showConfirm = false">
      <div class="space-y-4 text-sm">
        <p>
          Tu vas supprimer <strong>{{ pendingDelete.length }} compte{{ pendingDelete.length > 1 ? "s" : "" }}</strong>
          ainsi que leurs inscriptions aux cours et leurs photos.
          <strong class="text-red-500">Cette action est irréversible.</strong>
        </p>
        <ul class="max-h-40 overflow-y-auto rounded-md bg-surface-2 p-2 text-xs">
          <li v-for="u in pendingDelete" :key="u.id" class="capitalize">
            {{ [u.firstname, u.name].filter(Boolean).join(" ") || u.email }}
          </li>
        </ul>
        <label class="block">
          Pour confirmer, écris <strong>{{ pendingDelete.length }}</strong> :
          <input
            v-model.trim="confirmText"
            inputmode="numeric"
            class="mt-1 block min-h-11 w-full rounded-md border border-border bg-bg px-3 text-text"
          />
        </label>
        <div class="flex gap-2">
          <button type="button" class="min-h-11 flex-1 rounded-md bg-surface-2" @click="showConfirm = false">
            Annuler
          </button>
          <button
            type="button"
            class="min-h-11 flex-1 rounded-md bg-red-600 font-medium text-white disabled:opacity-40"
            :disabled="confirmText !== String(pendingDelete.length)"
            @click="confirmBulkDelete"
          >
            Supprimer
          </button>
        </div>
      </div>
    </TheModal>
  </section>
</template>

<script>
import TheModal from "@/components/TheModal.vue";
import { useDialog } from "~/composables/useDialog";

// Liste de comptes avec sélection multiple. Réutilisée pour les comptes en
// attente d'activation et pour les comptes désactivés pour inactivité.
export default {
  name: "BulkSelectableUserList",
  components: { TheModal },
  props: {
    users: { type: Array, required: true },
    title: { type: String, required: true },
    emptyText: { type: String, default: "Aucun compte." },
    reactivateLabel: { type: String, default: "Réactiver" },
    // La suppression (unitaire et groupée) est réservée au Super Admin.
    canDelete: { type: Boolean, default: false },
    busy: { type: Boolean, default: false },
    pageSize: { type: Number, default: 10 },
  },
  emits: ["reactivate", "delete", "bulk-reactivate", "bulk-delete", "selection-start"],
  data() {
    return {
      currentPage: 1,
      selectedIds: [],
      showConfirm: false,
      pendingDelete: [],
      confirmText: "",
    };
  },
  computed: {
    totalPages() {
      return Math.max(1, Math.ceil(this.users.length / this.pageSize));
    },
    paginatedUsers() {
      const start = (this.currentPage - 1) * this.pageSize;
      return this.users.slice(start, start + this.pageSize);
    },
    allSelected() {
      return this.users.length > 0 && this.selectedIds.length === this.users.length;
    },
    someSelected() {
      return this.selectedIds.length > 0;
    },
  },
  watch: {
    // La liste est rechargée après une action : on oublie les comptes disparus.
    users(list) {
      const ids = new Set(list.map(u => u.id));
      this.selectedIds = this.selectedIds.filter(id => ids.has(id));
      if (this.currentPage > this.totalPages) this.currentPage = this.totalPages;
    },
  },
  methods: {
    toggle(id) {
      const i = this.selectedIds.indexOf(id);
      if (i === -1) {
        if (this.selectedIds.length === 0) this.$emit("selection-start");
        this.selectedIds.push(id);
      } else {
        this.selectedIds.splice(i, 1);
      }
    },
    toggleAll() {
      if (!this.allSelected && this.selectedIds.length === 0) this.$emit("selection-start");
      this.selectedIds = this.allSelected ? [] : this.users.map(u => u.id);
    },
    clearSelection() {
      this.selectedIds = [];
    },
    selectedUsers() {
      const ids = new Set(this.selectedIds);
      return this.users.filter(u => ids.has(u.id));
    },
    emitBulk(event) {
      this.$emit(event, this.selectedUsers());
    },
    async confirmSingleDelete(user) {
      const label = [user.firstname, user.name].filter(Boolean).join(" ") || user.email;
      const ok = await useDialog().confirm(`Supprimer définitivement le compte de ${label} ? Cette action est irréversible.`,
        { title: "Supprimer le compte", danger: true, confirmLabel: "Supprimer" });
      if (ok) {
        this.$emit("delete", user);
      }
    },
    openBulkDelete() {
      this.pendingDelete = this.selectedUsers();
      this.confirmText = "";
      this.showConfirm = true;
    },
    confirmBulkDelete() {
      this.showConfirm = false;
      this.$emit("bulk-delete", this.pendingDelete);
    },
  },
};
</script>

<style scoped>
.bulkbar-enter-active,
.bulkbar-leave-active {
  transition: transform 0.2s ease;
}
.bulkbar-enter-from,
.bulkbar-leave-to {
  transform: translateY(100%);
}
</style>
