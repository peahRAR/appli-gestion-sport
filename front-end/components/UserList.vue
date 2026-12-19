<template>
  <div>
    <!-- Recherche -->
    <div class="relative">
      <Icon name="ph:magnifying-glass" class="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-text-muted" aria-hidden="true" />
      <input v-model.trim="searchQuery" type="search" placeholder="Rechercher un membre…" aria-label="Rechercher un membre"
        class="ui-input pl-10" />
    </div>

    <!-- Filtres -->
    <div class="mt-3 flex flex-wrap gap-2" role="group" aria-label="Filtrer les membres">
      <button v-for="f in shownFilters" :key="f.value" type="button" :aria-pressed="filterOption === f.value"
        class="min-h-9 rounded-full border px-3 text-sm font-semibold"
        :class="filterOption === f.value ? 'border-accent bg-accent text-accent-fg' : 'border-border bg-surface text-text'"
        @click="filterOption = f.value">
        {{ f.label }}
        <span class="ml-0.5 opacity-70">{{ countFor(f.value) }}</span>
      </button>
    </div>

    <!-- Tri -->
    <div class="mt-3 flex items-center gap-2">
      <label for="user-sort" class="text-sm text-text-muted">Trier par</label>
      <select id="user-sort" v-model="currentSortBy" class="ui-input w-auto flex-1">
        <option v-for="s in sorts" :key="s.value" :value="s.value">{{ s.label }}</option>
      </select>
      <button type="button" class="ui-icon-btn" :aria-label="asc ? 'Ordre croissant' : 'Ordre décroissant'"
        @click="asc = !asc">
        <Icon :name="asc ? 'ph:sort-ascending' : 'ph:sort-descending'" class="h-5 w-5" aria-hidden="true" />
      </button>
    </div>

    <p class="mt-3 text-sm text-text-muted">{{ sortedUsers.length }} membre{{ sortedUsers.length > 1 ? "s" : "" }}</p>

    <ul class="mt-2 divide-y divide-border overflow-hidden rounded-xl border border-border">
      <li v-for="user in visibleUsers" :key="user.id">
        <button type="button" class="flex min-h-16 w-full items-center gap-3 bg-surface px-3 py-2 text-left hover:bg-bg"
          :aria-label="`Ouvrir la fiche de ${fullName(user)}`" @click="$emit('open-modal', user)">
          <img v-if="user.avatar" :src="user.avatar" alt="" loading="lazy"
            class="h-11 w-11 shrink-0 rounded-full object-cover" />
          <span v-else class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-bg text-text-muted">
            <Icon name="ph:user" class="h-5 w-5" aria-hidden="true" />
          </span>

          <span class="min-w-0 flex-1">
            <span class="flex items-center gap-1.5">
              <span class="truncate font-semibold capitalize">{{ fullName(user) }}</span>
              <span v-if="user.hasFmmafLicense" class="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                :class="{ 'ring-1 ring-border-strong': (user.grade || 'blanc') === 'blanc' }"
                :style="{ backgroundColor: gradeColor(user.grade) }" :title="`Grade ${gradeLabel(user.grade)}`"></span>
            </span>
            <span class="mt-0.5 flex flex-wrap gap-1">
              <span v-for="c in chips(user)" :key="c.label" class="ui-chip" :class="c.cls">{{ c.label }}</span>
            </span>
          </span>

          <span v-if="sortValue(user)" class="shrink-0 text-sm font-semibold text-text-muted">{{ sortValue(user) }}</span>
          <Icon name="ph:caret-right" class="h-5 w-5 shrink-0 text-text-muted" aria-hidden="true" />
        </button>
      </li>
      <li v-if="visibleUsers.length === 0" class="bg-surface px-3 py-6 text-center text-sm text-text-muted">
        Aucun membre trouvé.
      </li>
    </ul>

    <button v-if="visibleUsers.length < sortedUsers.length" type="button" class="ui-btn ui-btn-secondary mt-3 w-full"
      @click="shown += pageSize">
      Afficher plus ({{ sortedUsers.length - visibleUsers.length }} restant{{ sortedUsers.length - visibleUsers.length > 1 ? "s" : "" }})
    </button>
  </div>
</template>

<script>
import { gradeLabel, gradeColor } from "~/utils/fmmaf";

const PAGE = 25;

function paymentLate(u) {
  return !u.date_end_pay || new Date(u.date_end_pay) < new Date();
}

export default {
  props: {
    users: { type: Array, required: true },
  },
  emits: ["open-modal"],
  data() {
    return {
      asc: true,
      currentSortBy: "name",
      filterOption: "all",
      searchQuery: "",
      pageSize: PAGE,
      shown: PAGE,
      filters: [
        { value: "all", label: "Tous" },
        { value: "toFix", label: "À régulariser" },
        { value: "noPay", label: "Cotisation expirée" },
        { value: "noLicense", label: "Sans licence" },
        { value: "sanctioned", label: "Sanctionnés" },
        { value: "staff", label: "Admins" },
        { value: "homme", label: "Hommes" },
        { value: "femme", label: "Femmes" },
      ],
      sorts: [
        { value: "name", label: "Nom" },
        { value: "firstname", label: "Prénom" },
        { value: "age", label: "Âge" },
        { value: "weight", label: "Poids" },
        { value: "date_end_pay", label: "Fin de cotisation" },
      ],
    };
  },
  computed: {
    // Les filtres vides n'apportent rien : on ne garde que « Tous » et le filtre actif.
    shownFilters() {
      return this.filters.filter(f => f.value === "all" || f.value === this.filterOption || this.countFor(f.value) > 0);
    },
    sortedUsers() {
      const base = this.searchUsers(this.applyFilter(this.users, this.filterOption));
      const key = this.currentSortBy;
      const dir = this.asc ? 1 : -1;
      return [...base].sort((a, b) => {
        const va = key === "date_end_pay" ? (a[key] ? new Date(a[key]).getTime() : 0) : a[key];
        const vb = key === "date_end_pay" ? (b[key] ? new Date(b[key]).getTime() : 0) : b[key];
        const na = Number(va);
        const nb = Number(vb);
        if (va !== "" && vb !== "" && va != null && vb != null && Number.isFinite(na) && Number.isFinite(nb)) {
          return (na - nb) * dir;
        }
        return (va ?? "").toString().localeCompare((vb ?? "").toString(), "fr", { sensitivity: "base" }) * dir;
      });
    },
    visibleUsers() {
      return this.sortedUsers.slice(0, this.shown);
    },
  },
  watch: {
    filterOption() { this.shown = PAGE; },
    searchQuery() { this.shown = PAGE; },
    currentSortBy() { this.shown = PAGE; },
  },
  methods: {
    gradeLabel,
    gradeColor,
    fullName(u) {
      return [u.firstname, u.name].filter(Boolean).join(" ") || u.email || "Sans nom";
    },
    applyFilter(users, f) {
      const now = new Date();
      switch (f) {
        case "toFix": return users.filter(u => paymentLate(u) || !u.hasLicense);
        case "noPay": return users.filter(paymentLate);
        case "noLicense": return users.filter(u => !u.hasLicense);
        case "sanctioned": return users.filter(u =>
          (u.penalty_until && new Date(u.penalty_until) > now) || (u.blocked_until && new Date(u.blocked_until) > now));
        case "staff": return users.filter(u => u.role === 1 || u.role === 2);
        case "homme": return users.filter(u => u.gender === true);
        case "femme": return users.filter(u => u.gender === false);
        default: return users;
      }
    },
    countFor(f) {
      return this.applyFilter(this.users, f).length;
    },
    searchUsers(users) {
      const norm = s => (s ?? "").toString().normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
      const q = norm(this.searchQuery);
      if (!q) return users;
      return users.filter(u => {
        const first = norm(u.firstname);
        const last = norm(u.name);
        return `${first} ${last}`.includes(q) || `${last} ${first}`.includes(q) || norm(u.email).includes(q);
      });
    },
    chips(u) {
      const now = new Date();
      const out = [];
      if (u.role === 2) out.push({ label: "Super admin", cls: "bg-accent/15 text-accent" });
      else if (u.role === 1) out.push({ label: "Admin", cls: "bg-accent/15 text-accent" });
      if (u.blocked_until && new Date(u.blocked_until) > now) out.push({ label: "Bloqué", cls: "bg-red-600/15 text-red-700 dark:text-red-300" });
      else if (u.penalty_until && new Date(u.penalty_until) > now) out.push({ label: "Pénalisé", cls: "bg-orange-500/15 text-orange-700 dark:text-orange-300" });
      if (paymentLate(u)) out.push({ label: "Cotisation expirée", cls: "bg-red-600/15 text-red-700 dark:text-red-300" });
      if (!u.hasLicense) out.push({ label: "Sans licence", cls: "bg-orange-500/15 text-orange-700 dark:text-orange-300" });
      if (u.hasFmmafLicense && u.formation && u.formation !== "aucune") out.push({ label: u.formation, cls: "bg-bg text-text-muted" });
      return out;
    },
    // Valeur affichée à droite quand on trie par autre chose que le nom.
    sortValue(u) {
      switch (this.currentSortBy) {
        case "age": return u.age != null && u.age !== "" ? `${u.age} ans` : "";
        case "weight": return u.weight ? `${u.weight} kg` : "";
        case "date_end_pay": return u.date_end_pay ? new Date(u.date_end_pay).toLocaleDateString("fr-FR") : "";
        default: return "";
      }
    },
  },
};
</script>
