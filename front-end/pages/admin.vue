<template>
  <div>
    <TheSkeleton v-if="loading" />
    <div v-else>
      <div class="container mx-auto py-8">
        <div class="flex items-center justify-between gap-4 flex-wrap ml-2 mb-4">
          <h1 class="text-3xl font-semibold">
            Administration
          </h1>
          <StandaloneRefreshButton @refresh="refreshAll" />
        </div>
        <!-- Onglets : une section à la fois, pensé pour le mobile -->
        <nav class="sticky top-0 z-30 -mx-0 mb-4 bg-bg/95 backdrop-blur px-2 py-2" aria-label="Sections de l'administration">
          <div class="flex gap-2 overflow-x-auto pb-1" role="tablist">
            <button v-for="t in adminTabs" :key="t.id" type="button" role="tab" :aria-selected="tab === t.id"
              class="relative min-h-11 shrink-0 rounded-full border px-4 text-sm font-semibold"
              :class="tab === t.id ? 'border-accent bg-accent text-accent-fg' : 'border-border bg-surface text-text'"
              @click="setTab(t.id)">
              {{ t.label }}
              <span v-if="t.count" class="ml-1 rounded-full bg-red-600 px-1.5 py-0.5 text-xs text-white">{{ t.count }}</span>
            </button>
          </div>
        </nav>

        <div v-show="tab === 'members'">
        <!-- Comptes en attente d'activation (isActive = false) -->
        <div class="mb-8 bg-surface mx-2 rounded-sm p-2">
          <BulkSelectableUserList ref="pendingList" title="Comptes en attente d'activation"
            empty-text="Aucun compte en attente d'activation." reactivate-label="Activer"
            :users="filterUsers(false)" :can-delete="getUserRole() === 2" :busy="bulkBusy"
            @selection-start="clearOtherSelection('pendingList')"
            @reactivate="reactivateUser" @delete="deleteUser"
            @bulk-reactivate="bulkActivate" @bulk-delete="bulkDelete" />
        </div>
        <!-- USERS List -->
        <div class="mb-8 bg-surface mx-2 rounded-sm p-2" style="overflow-x: auto">
          <UserList :key="usersKey" :users="preprocessUsers(filterUsers(true))" :sortByList :filterList :activeColumns
            :defaultColumns :columnsNames @update:users="updateUsers" @open-modal="openModal" />
        </div>
        </div>

        <div v-show="tab === 'courses'">
        <!-- Creer un cour  -->
        <div class="bg-surface mx-2 rounded-sm p-2">
          <create-course-form @create="createCourse" />
        </div>

        <!-- Liste des cours -->
        <div class="mt-8 bg-surface mx-2 rounded-sm p-2 overflow-x-auto">
          <event-list :events="events" @edit-event="editEvent" :base-url="getUrl()" @delete-event="deleteEvent" />
        </div>

        <!-- Ajouté une alerte -->
        <div class="bg-surface mx-2 rounded-sm p-2 mb-10">
          <add-alert-form @new-alert="submitAlert" />
        </div>
        <!-- Liste des alertes -->
        <div class="mb-8 bg-surface mx-2 rounded-sm p-2 overflow-x-hidden">
          <AlertList :alerts="alerts" @delete-alert="deleteAlert" />
        </div>
        </div>

        <div v-show="tab === 'discipline'">
        <!-- Système de croix : sanctions en cours + journal -->
        <div class="mb-8 bg-surface mx-2 rounded-sm p-2">
          <SanctionedList ref="sanctioned" :base-url="getUrl()" />
        </div>
        <div class="mb-8 bg-surface mx-2 rounded-sm p-2">
          <DisciplineLog ref="disciplineLog" :base-url="getUrl()" />
        </div>
        </div>

        <div v-show="tab === 'inactive'">
        <!-- Comptes désactivés automatiquement pour inactivité (distinct de la liste ci-dessus) -->
        <div class="mb-8 bg-surface mx-2 rounded-sm p-2">
          <BulkSelectableUserList ref="inactivityList" title="Comptes désactivés pour inactivité"
            empty-text="Aucun compte désactivé pour inactivité." reactivate-label="Réactiver"
            :users="inactivityDeactivatedUsers" :can-delete="getUserRole() === 2" :busy="bulkBusy"
            @selection-start="clearOtherSelection('inactivityList')"
            @reactivate="reactivateInactivityAccount" @delete="deleteUser"
            @bulk-reactivate="bulkReactivateInactivity" @bulk-delete="bulkDelete">
            <template #details="{ user }">
              Dernière connexion : {{ user.last_login_at ? formatDate(user.last_login_at) : "jamais" }}
              · Désactivé le {{ user.deactivated_at ? formatDate(user.deactivated_at) : "—" }}
            </template>
          </BulkSelectableUserList>
        </div>
        </div>

        <div v-show="tab === 'club'">
        <!-- Liste des clefs -->
        <div class="mt-8 bg-surface mx-2 rounded-sm p-2 overflow-x-auto">
          <HolderManager :users="users" :baseUrl="getUrl()" endpoint="/keys" number-field="keyNumber"
            label-singular="Clé" label-plural="Clés" icon-name="material-symbols:key-outline" />
        </div>

        <!-- Liste des badges -->
        <div class="mt-8 bg-surface mx-2 rounded-sm p-2 overflow-x-auto">
          <HolderManager :users="users" :baseUrl="getUrl()" endpoint="/badges" number-field="badgeNumber"
            label-singular="Badge" label-plural="Badges" icon-name="material-symbols:badge-outline" />
        </div>

        <!-- Gestion des fédérations -->
        <div class="mt-8 bg-surface mx-2 rounded-sm p-2 overflow-x-auto">
          <federation-manager :baseUrl="getUrl()" />
        </div>

        <!-- Purge de fin de saison (Super Admin uniquement) -->
        <div v-if="getUserRole() === 2" class="mt-8 bg-surface mx-2 rounded-sm p-2 overflow-x-auto">
          <PurgeSection :baseUrl="getUrl()" />
        </div>

        </div>
      </div>

      <EditUserModal :isOpen="showModalSelectedUser" :user="selectedUser" :baseUrl="getUrl()"
        :licenses="selectedUserLicenses" :licensesLoading="licensesLoading" :licensesError="licensesError"
        @close="closeModalUser" @update-user="updateUser" @delete-user="deleteUser" @change-role="changeUserRole" @user-patched="onUserPatched"
        @licenses-saved="onLicensesSaved" />

      <!-- Modal For Editing Event -->
      <EditEventModal :isOpen="showModal" :event="editedEvent" @close="closeModal" @save-changes="saveChanges" />

      <TheModal :isOpen="showErrorModal" title="Message" @close="closeErrorModal">{{ this.errorMessage }}</TheModal>
    </div>
  </div>
</template>
<script>
import { formatDate, calculateAge } from "~/composables/useDateFormat";

export default {
  data() {
    return {
      users: [], // User List
      usersKey: 0, // Force re-render UserList
      selectedUser: null, // user selected
      inactiveUsers: [], // Unactivate User
      events: [], // Events List
      showModal: false, // Open or Close Modal
      editedEvent: {}, // Modify Event
      sortBy: null, // handleSort BY
      sortOrder: null, // handleSort Order
      showModalSelectedUser: false, // Show or close Selected User
      loading: true,
      showErrorModal: false,
      errorMessage: null,
      selectedUserLicenses: [],
      licensesLoading: false,
      licensesError: '',
      licensesCache: new Map(),
      alerts: [],
      inactivityDeactivatedUsers: [],
      bulkBusy: false,
      tab: "members",
      sortByList: [
        { cat: "Nom", value: "name" },
        { cat: "Prénom", value: "firstname" },
        { cat: "Age", value: "age" },
        { cat: "Poids", value: "weight" },

      ],
      filterList: [
        { filter: "Filtrer par ...", value: "all" },
        { filter: "Hommes", value: "homme" },
        { filter: "Femmes", value: "femme" },
        { filter: "Date de fin de paiement", value: "dateEndPay" },
      ],
      activeColumns: ["name", "firstname"],
      defaultColumns: ["name", "firstname"],
      columnsNames: { name: "Nom", firstname: "Prénom", age: "Âge", weight: "Poids" },
    };
  },
  async mounted() {
    // Onglet mémorisé dans l'URL (?tab=...) pour garder sa place au rafraîchissement.
    const fromUrl = this.$route.query.tab;
    if (["members", "courses", "discipline", "inactive", "club"].includes(fromUrl)) this.tab = fromUrl;
    // Get The element from the Api At the composant Mounted
    await this.checkUserRole(); // check UserRole
    await this.loadEvents(); // Events
    await this.loadAllUsers(); // Users
    await this.fetchAlerts(); // Alerts
    await this.loadInactivityDeactivatedUsers();
    // iOS standalone PWA: re-fetch everything when the app comes back from
    // the background instead of staying stuck on stale data
    // (see plugins/refetch-on-foreground.client.ts).
    window.addEventListener("app:refresh", this.refreshAll);
  },
  beforeUnmount() {
    window.removeEventListener("app:refresh", this.refreshAll);
  },
  computed: {
    adminTabs() {
      return [
        { id: "members", label: "Membres", count: this.filterUsers(false).length },
        { id: "courses", label: "Cours & alertes" },
        { id: "discipline", label: "Croix" },
        { id: "inactive", label: "Inactifs", count: this.inactivityDeactivatedUsers.length },
        { id: "club", label: "Clés, badges & saison" },
      ];
    },
    // Duration In Hours from minutes
    durationInHours: {
      get() {
        // Return The value of duration /60
        return this.newCourse.duration / 60;
      },
      set(value) {
        // Update newCourse.duration value * 60
        this.newCourse.duration = value * 60;
      },
    },
  },
  methods: {

    refreshAll() {
      this.loadEvents();
      this.loadAllUsers();
      this.fetchAlerts();
      this.loadInactivityDeactivatedUsers();
      this.$refs.sanctioned?.reload();
      this.$refs.disciplineLog?.reload();
    },

    preprocessUsers(users) {
      return users.map((user) => ({
        ...user,
        age: typeof user.birthday === 'number'
          ? user.birthday
          : this.calculateAge(user.birthday),
        // si tu veux afficher "Kg" dans le tableau sans casser le tri, ajoute un label séparé
        weightLabel: user.weight ? `${user.weight} Kg` : "—",
      }));
    },
    calculateAge(birthday) {
      return calculateAge(birthday);
    },
    getUrl() {
      const config = useRuntimeConfig();
      const url = config.public.siteUrl;
      return url;
    },
    async checkUserRole() {
      // Récupérer le token d'accès depuis le localStorage
      const accessToken = localStorage.getItem("accessToken");

      if (!accessToken) {
        // Gérer le cas où il n'y a pas de token d'accès, par exemple, déconnecter l'utilisateur ou le rediriger vers la page de connexion
        document.location.href = "/";
        return;
      }

      // Vérifiez si le token est encore valide
      const decodedToken = JSON.parse(atob(accessToken.split(".")[1]));
      const expirationDate = new Date(decodedToken.exp * 1000); // Convertir la date d'expiration en millisecondes
      if (expirationDate < new Date()) {
        localStorage.removeItem("accessToken");
        // Redirection vers la page d'accueil si la date d'expiration est dépassée
        document.location.href = "/";
        return;
      }

      try {
        // Analyser le token d'accès pour obtenir les informations sur l'utilisateur, y compris son rôle
        const tokenPayload = JSON.parse(atob(accessToken.split(".")[1]));

        // Récupérer le rôle de l'utilisateur depuis les informations du token
        const userRole = tokenPayload.role;

        // Vérifiez si le rôle de l'utilisateur n'est pas égal à 1 ou 2
        if (userRole !== 1 && userRole !== 2) {
          // Rediriger l'utilisateur vers une autre page
          document.location.href = "/";
        }
      } catch (error) {
        console.error("Erreur lors de l'analyse du token d'accès:", error);
        // Gérer les erreurs d'une manière appropriée, par exemple, déconnecter l'utilisateur ou afficher un message d'erreur
      }
    },
    async loadEvents() {
      const url = this.getUrl();
      try {
        const token = localStorage.getItem("accessToken");
        // fetch() classique (pas useFetch) : useFetch met sa réponse en cache
        // par clé dérivée de l'URL — un rappel après une mutation (création,
        // édition, suppression d'un cours) pouvait renvoyer l'ancienne liste
        // en cache au lieu de refaire un vrai appel réseau.
        const response = await fetch(`${url}/events/all`, {
          method: "GET",
          mode: "cors",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();

        const arr = Array.isArray(data) ? data : [];
        // normalise camelCase / snake_case
        this.events = arr.map(ev => ({
          ...ev,
          isVisible: typeof ev.isVisible === 'boolean'
            ? ev.isVisible
            : (typeof ev.is_visible === 'boolean' ? ev.is_visible : true),
        }));
      } catch (error) {
        console.error("Erreur lors du chargement des événements", error);
      }
    }
    ,
    async createCourse(newCourseData) {
      try {
        newCourseData.places = newCourseData.totalPlaces;
        const url = this.getUrl();
        const token = localStorage.getItem("accessToken");
        // Request Post for create new Event
        const response = await fetch(`${url}/events`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(newCourseData),
        });

        // Check if the request return status 200 (OK)
        if (response.ok) {
          // Afficher un message de succès
          this.openErrorModal();
          this.errorMessage = "Le cours a été créé avec succès!";
          // Rafraîchir la liste des événements
          this.loadEvents();
        } else {
          // En cas d'erreur
          this.openErrorModal();
          this.errorMessage = "Erreur lors de la création du cours";
        }
      } catch (error) {
        // En cas d'erreur
        this.openErrorModal();
        this.errorMessage = "Erreur lors de la création du cours: " + error;
      }
    },
    async loadAllUsers() {
      try {
        const token = localStorage.getItem("accessToken");
        const url = this.getUrl();
        // fetch() classique (pas useFetch) : useFetch met sa réponse en cache
        // par clé dérivée de l'URL — un rappel après une mutation (activation,
        // suppression...) pouvait renvoyer l'ancienne liste en cache au lieu
        // de refaire un vrai appel réseau.
        const response = await fetch(`${url}/users`, {
          method: "GET",
          mode: "cors",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        this.users = await response.json();
        this.loading = false;
      } catch (error) {
        console.error("Erreur lors du chargement des utilisateurs", error);
      }

    },
    filterUsers(isActive) {
      // Covert the respons in JSON
      const allUsers = this.users;
      // Filter Users
      const users = allUsers.filter(
        (user) => user.isActive === isActive
      );

      return users
    },
    async loadLicensesFor(userId) {
      this.licensesError = '';
      this.licensesLoading = true;
      try {
        // cache
        if (this.licensesCache.has(userId)) {
          this.selectedUserLicenses = this.licensesCache.get(userId);
          this.licensesLoading = false; // ✅ éviter de rester bloqué en "loading"
          return;
        }

        const token = localStorage.getItem('accessToken');
        const url = this.getUrl();
        const res = await fetch(`${url}/users/${userId}/licenses`, {
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const raw = await res.json();

        // ✅ filtre legacy + numéros vides, puis tri (par code fédé ici)
        const processed = (Array.isArray(raw) ? raw : [])
          .filter(l => !l?.isLegacy && !!l?.number_plain)
          .sort((a, b) => (a?.federation?.code || '').localeCompare(b?.federation?.code || ''));

        this.selectedUserLicenses = processed;

        // ✅ stocke une copie pour éviter les effets de bord si tu muteras selectedUserLicenses ailleurs
        this.licensesCache.set(userId, JSON.parse(JSON.stringify(processed)));
      } catch (e) {
        console.error(e);
        this.selectedUserLicenses = [];
        this.licensesError = "Impossible de charger les licences.";
      } finally {
        this.licensesLoading = false;
      }
    },
    async onLicensesSaved() {
      if (this.selectedUser?.id) {
        this.licensesCache.delete(this.selectedUser.id);
        await this.loadLicensesFor(this.selectedUser.id);

        // loadLicensesFor() only refreshes the read-only licence display —
        // hasFmmafLicense (drives the grade/formation section + name badge)
        // needs to be recomputed too, otherwise it stays stale until the
        // modal is closed and reopened.
        const hasFmmafLicense = this.selectedUserLicenses.some(
          (l) => l?.federation?.code === 'FMMAF' && !!l?.number_plain
        );
        this.selectedUser = { ...this.selectedUser, hasFmmafLicense };
        this.users = this.users.map((u) =>
          u.id === this.selectedUser.id ? { ...u, hasFmmafLicense } : u
        );
      }
    },

    // Open Selected User Modal to show user details
    openModal(user) {
      this.selectedUser = user;
      this.selectedUserLicenses = [];
      this.showModalSelectedUser = true;
      if (user?.id) this.loadLicensesFor(user.id);
    },
    // Close User modal
    closeModalUser() {
      this.selectedUser = null;
      this.showModalSelectedUser = false;
    },
    // Format date (JJ/MM/AAAA)
    formatDate(dateString) {
      return formatDate(dateString);
    },
    // Update user method
    async updateUser(patch) {
      try {
        if (!this.selectedUser) {
          console.error("Aucun utilisateur sélectionné.");
          return;
        }

        const token = localStorage.getItem("accessToken");
        const userId = this.selectedUser.id;
        const url = this.getUrl();

        // Avatar (Blob) envoyé par la modale → multipart, réservé aux admins
        // côté back (voir users.controller.ts update()).
        const { avatar, ...rest } = patch;
        let response;
        if (avatar instanceof Blob) {
          const fd = new FormData();
          fd.append("user", JSON.stringify(rest));
          fd.append("file", avatar);
          response = await fetch(`${url}/users/${userId}`, {
            method: "PATCH",
            mode: "cors",
            headers: { Authorization: `Bearer ${token}` }, // pas de Content-Type ici
            body: fd,
          });
        } else {
          response = await fetch(`${url}/users/${userId}`, {
            method: "PATCH",
            mode: "cors",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(rest),
          });
        }

        if (!response.ok) {
          const txt = await response.text();
          throw new Error(`HTTP ${response.status} - ${txt}`);
        }

        const updated = await response.json();

        // ✅ réinjecte la réponse côté UI
        this.selectedUser = { ...this.selectedUser, ...updated };
        this.users = this.users.map(u => (u.id === this.selectedUser.id ? { ...u, ...updated } : u));

        this.openErrorModal();
        this.errorMessage = "Mise à jour réussie";
        this.closeModalUser(); // ✅ c'était closeModal() (la modale d'event)
      } catch (error) {
        console.error(error);
        this.openErrorModal();
        this.errorMessage = "Erreur lors de la mise à jour de l'utilisateur";
      }
    },
    // Method for activate user is not yet
    async reactivateUser(user) {
      try {
        const token = localStorage.getItem("accessToken");
        const userId = user.id;
        const url = this.getUrl();
        // Patch Request at the api
        const response = await fetch(`${url}/admin/${userId}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        });

        // Check the response and showw error message if it's not ok
        this.openErrorModal();
        (this.errorMessage = "Utilisateur activé avec succès"), response;
        await this.loadAllUsers();
      } catch (error) {
        this.openErrorModal();
        (this.errorMessage = "Erreur lors de la réactivation de l'utilisateur"),
          error;
        // Show error message
      }
    },
    async deleteUser(user) {
      try {
        const token = localStorage.getItem("accessToken");
        const userId = user.id;
        const url = this.getUrl();

        // Supprimer la demande à l'API
        const response = await fetch(`${url}/users/${userId}`, {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        // Si la réponse est réussie, supprimez l'utilisateur de la liste inactiveUsers
        if (response.ok) {
          this.openErrorModal();
          this.errorMessage = "L'utilisateur a été supprimé !";
          this.closeModalUser();
          this.loadAllUsers();
          this.loadInactivityDeactivatedUsers();
        } else {
          this.openErrorModal();
          this.errorMessage = "Erreur lors de la suppression de l'utilisateur";
        }
      } catch (error) {
        // En cas d'erreur, afficher un message d'erreur ou gérer l'erreur en conséquence
        console.error(
          "Erreur lors de la suppression de l'utilisateur :",
          error
        );
        // Afficher un message d'erreur ou effectuer d'autres actions en cas d'erreur
      }
    },
    setTab(id) {
      this.tab = id;
      this.$router.replace({ query: { ...this.$route.query, tab: id } });
      // Change d'onglet = change de liste : on vide les sélections groupées.
      this.$refs.pendingList?.clearSelection();
      this.$refs.inactivityList?.clearSelection();
    },
    onUserPatched(patch) {
      this.users = this.users.map(u => (u.id === patch.id ? { ...u, ...patch } : u));
      if (this.selectedUser?.id === patch.id) this.selectedUser = { ...this.selectedUser, ...patch };
    },
    // Une seule barre d'actions groupées à la fois : commencer une sélection
    // dans une liste vide la sélection de l'autre.
    clearOtherSelection(activeRef) {
      for (const r of ["pendingList", "inactivityList"]) {
        if (r !== activeRef) this.$refs[r]?.clearSelection();
      }
    },
    showResult(message) {
      this.openErrorModal();
      this.errorMessage = message;
    },
    // Les endpoints d'activation sont unitaires (un email par compte) : on les
    // enchaîne un par un pour ne pas saturer le serveur d'emails.
    async runSequential(users, buildRequest) {
      const token = localStorage.getItem("accessToken");
      const url = this.getUrl();
      let ok = 0;
      for (const user of users) {
        try {
          const { path, method } = buildRequest(user);
          const res = await fetch(`${url}${path}`, {
            method,
            headers: { Authorization: `Bearer ${token}` },
          });
          if (res.ok) ok++;
        } catch (error) {
          console.error(error);
        }
      }
      return ok;
    },
    async bulkActivate(users) {
      this.bulkBusy = true;
      try {
        const ok = await this.runSequential(users, u => ({ path: `/admin/${u.id}`, method: "PATCH" }));
        this.$refs.pendingList?.clearSelection();
        await this.loadAllUsers();
        this.showResult(ok === users.length
          ? `${ok} compte(s) activé(s).`
          : `${ok} compte(s) activé(s) sur ${users.length}. Les autres ont échoué, réessaie.`);
      } finally {
        this.bulkBusy = false;
      }
    },
    async bulkReactivateInactivity(users) {
      this.bulkBusy = true;
      try {
        const ok = await this.runSequential(users, u => ({ path: `/users/${u.id}/reactivate`, method: "PATCH" }));
        this.$refs.inactivityList?.clearSelection();
        await this.loadInactivityDeactivatedUsers();
        await this.loadAllUsers();
        this.showResult(ok === users.length
          ? `${ok} compte(s) réactivé(s).`
          : `${ok} compte(s) réactivé(s) sur ${users.length}. Les autres ont échoué, réessaie.`);
      } finally {
        this.bulkBusy = false;
      }
    },
    async bulkDelete(users) {
      this.bulkBusy = true;
      try {
        const token = localStorage.getItem("accessToken");
        const url = this.getUrl();
        const res = await fetch(`${url}/users/bulk-delete`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ ids: users.map(u => u.id) }),
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.message || `HTTP ${res.status}`);
        }
        const { deletedCount, failed } = await res.json();
        this.$refs.pendingList?.clearSelection();
        this.$refs.inactivityList?.clearSelection();
        await this.loadAllUsers();
        await this.loadInactivityDeactivatedUsers();
        this.showResult(failed.length === 0
          ? `${deletedCount} compte(s) supprimé(s).`
          : `${deletedCount} compte(s) supprimé(s), ${failed.length} n'ont pas pu l'être.`);
      } catch (error) {
        console.error(error);
        this.showResult(`Erreur lors de la suppression groupée : ${error.message}`);
      } finally {
        this.bulkBusy = false;
      }
    },
    async loadInactivityDeactivatedUsers() {
      try {
        const token = localStorage.getItem("accessToken");
        const url = this.getUrl();
        const response = await fetch(`${url}/users/inactive/deactivated`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        this.inactivityDeactivatedUsers = await response.json();
      } catch (error) {
        console.error("Erreur lors du chargement des comptes désactivés pour inactivité :", error);
      }
    },
    async reactivateInactivityAccount(user) {
      try {
        const token = localStorage.getItem("accessToken");
        const url = this.getUrl();
        const response = await fetch(`${url}/users/${user.id}/reactivate`, {
          method: "PATCH",
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        this.openErrorModal();
        this.errorMessage = "Compte réactivé avec succès";
        await this.loadInactivityDeactivatedUsers();
        await this.loadAllUsers();
      } catch (error) {
        this.openErrorModal();
        this.errorMessage = "Erreur lors de la réactivation du compte";
      }
    },
    // Extract the user role from the token in localStorage
    getUserRole() {
      const token = localStorage.getItem("accessToken");
      if (token) {
        const tokenParts = token.split(".");
        if (tokenParts.length === 3) {
          const payload = JSON.parse(atob(tokenParts[1]));
          return payload.role;
        } else {
          console.error("Token JWT invalide");
          return null;
        }
      } else {
        console.error("Token JWT introuvable dans le localStorage");
        return null;
      }
    },
    // Change the user role
    async changeUserRole(userId, newRole) {
      try {
        const token = localStorage.getItem("accessToken");
        if (token) {
          // Extract the Role of current user from the token payload
          const tokenParts = token.split(".");
          if (tokenParts.length === 3) {
            const payload = JSON.parse(atob(tokenParts[1]));

            if (payload.role === 2) {
              const url = this.getUrl();
              const response = await fetch(`${url}/admin/${userId}/${newRole}`, {
                method: "PUT",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${token}`,
                },
              });

              let responseData = null;

              if (response.ok) {
                // Only attempt to parse JSON if there is a body
                const text = await response.text();
                responseData = text ? JSON.parse(text) : {};

                this.openErrorModal();
                this.errorMessage = "Le rôle de l'utilisateur a été modifié avec succès";
                this.loadAllUsers(); // Corrected typo from loadAllUSers to loadAllUsers
                this.closeModalUser(); // Corrected typo from closeModal to closeModalUser
              } else {
                // Only attempt to parse JSON if there is a body
                const text = await response.text();
                responseData = text ? JSON.parse(text) : {};

                console.error("Erreur lors de la réponse de l'API :", responseData); // Log response data on error
                this.openErrorModal();
                this.errorMessage = "Erreur lors de la modification du rôle de l'utilisateur";
              }
            } else {
              this.openErrorModal();
              this.errorMessage = "Vous n'avez pas les permissions nécessaires pour effectuer cette action";
            }
          } else {
            throw new Error("Token JWT invalide");
          }
        } else {
          throw new Error("Token JWT introuvable dans le localStorage");
        }
      } catch (error) {
        console.error("Erreur :", error); // Log the error
        this.openErrorModal();
        this.errorMessage = "Erreur lors de la modification du rôle de l'utilisateur ";
      }
    },


    // Delete Event
    async deleteEvent(eventId) {
      try {
        const token = localStorage.getItem("accessToken");
        const url = this.getUrl();
        const response = await fetch(`${url}/events/${eventId}`, {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        if (response.ok) {
          this.loadEvents();

          this.openErrorModal();
          this.errorMessage = "L'événement a été supprimé avec succès!";
        } else {
          this.openErrorModal();
          this.errorMessage = "Erreur lors de la suppression de l'événement";
        }
      } catch (error) {
        this.openErrorModal();
        (this.errorMessage = "Erreur lors de la suppression de l'événement:"),
          error;
      }
    },
    // Close the modal Event Modify
    closeModal() {
      // Réinitilized the input
      this.editedEvent = {};
      // Hidde the modal
      this.showModal = false;
    },
    // Edit Event
    editEvent(event) {
      this.editedEvent = { ...event };
      this.showModal = true;
    },
    // Update Event
    async saveChanges(eventId, updatedEvent) {
      const token = localStorage.getItem("accessToken");
      const url = this.getUrl();
      try {
        if (eventId && typeof eventId === "number" && !isNaN(eventId)) {
          const response = await fetch(`${url}/events/${eventId}`, {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(updatedEvent),
          });

          if (response.ok) {
            this.openErrorModal();
            this.errorMessage = "Événement modifié avec succès";
            //refresh the evnts list
            this.loadEvents();
          } else {
            this.openErrorModal();
            this.errorMessage = "Erreur lors de la modification de l'événement";
          }
        } else {
          this.openErrorModal();
          (this.errorMessage = "Identifiant d'événement non valide :"), eventId;
        }
      } catch (error) {
        this.openErrorModal();
        (this.errorMessage = "Erreur lors de la modification de l'événement :"),
          error;
      } finally {
        this.closeModal();
        await this.loadEvents();
      }
    },
    openErrorModal() {
      this.showErrorModal = true;
    },
    //  Close Modal Password change
    closeErrorModal() {
      this.showErrorModal = false;

      this.errorMessage = "";
    },
    updateUsers(sortedUsers) {
      this.users = sortedUsers;
    },
    async submitAlert(newAlertData) {
      try {
        const token = localStorage.getItem("accessToken");
        const url = this.getUrl();
        // Envoyer les données au backend pour créer une nouvelle alerte
        const response = await fetch(`${url}/alerts`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(newAlertData), // Utiliser les données reçues de l'événement
        });

        if (!response.ok) {
          this.openErrorModal();
          this.errorMessage = "Erreur lors de la création de l'alerte";
        }

        // Afficher un message de succès
        this.openErrorModal();
        this.errorMessage = "L'alerte a été ajoutée !";

        // Mettre à jour les alertes après l'ajout d'une nouvelle alerte
        this.fetchAlerts();
      } catch (error) {
        console.error("Error adding alert:", error);
      }
    },
    async fetchAlerts() {
      try {
        const token = localStorage.getItem("accessToken");
        const url = this.getUrl();

        const response = await fetch(`${url}/alerts`, {
          method: "GET",
          mode: "cors",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        });
        if (!response.ok) {
          console.error(
            "Une Erreur est survenue durant la récupération des alertes"
          );
        }
        const data = await response.json();
        this.alerts = data;
      } catch (error) {
        console.error("Error fetching alerts:", error);
      }
    },
    async deleteAlert(alertId) {
      try {
        const token = localStorage.getItem("accessToken");
        const url = this.getUrl();

        const response = await fetch(`${url}/alerts/${alertId}`, {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        });

        if (!response.ok) {
          this.openErrorModal();
          this.errorMessage =
            "Une erreur s'est produite lors de la supression de l'alerte";
        }

        // Si la suppression réussit, vous pouvez mettre à jour vos données ou afficher un message de succès
        this.openErrorModal();
        this.errorMessage = "L'alerte à été suprimée avec succés !";

        // Mettre à jour les données, par exemple :
        this.fetchAlerts();
      } catch (error) {
        console.error(
          "Erreur lors de la suppression de l'alerte :",
          error.message
        );
      }
    },
  },
};
</script>
