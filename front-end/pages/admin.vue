<template>
  <div>
    <TheSkeleton v-if="loading" />
    <div v-else class="mx-auto max-w-2xl px-3 py-6">
      <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 class="text-2xl font-bold">Administration</h1>
        <StandaloneRefreshButton @refresh="refreshAll" />
      </div>

      <!-- Onglets : une section à la fois, sur plusieurs lignes plutôt qu'un défilement horizontal -->
      <nav class="mb-5" aria-label="Sections de l'administration">
        <div class="flex flex-wrap gap-2" role="tablist">
          <button v-for="t in adminTabs" :key="t.id" type="button" role="tab" :aria-selected="tab === t.id"
            class="inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold"
            :class="tab === t.id ? 'border-accent bg-accent text-accent-fg' : 'border-border bg-surface text-text'"
            @click="setTab(t.id)">
            <Icon :name="t.icon" class="h-4 w-4" aria-hidden="true" />
            {{ t.label }}
            <span v-if="t.count" class="rounded-full bg-red-600 px-1.5 py-0.5 text-xs leading-none text-white">{{ t.count }}</span>
          </button>
        </div>
      </nav>

      <!-- MEMBRES -->
      <div v-show="tab === 'members'" class="flex flex-col gap-4">
        <AdminSection v-if="filterUsers(false).length" title="Comptes à activer" icon="ph:user-plus"
          :count="filterUsers(false).length" subtitle="Nouvelles inscriptions en attente de validation.">
          <BulkSelectableUserList ref="pendingList" title="Comptes à activer"
            empty-text="Aucun compte en attente d'activation." reactivate-label="Activer"
            :users="filterUsers(false)" :can-delete="canDeleteAccounts" :busy="bulkBusy"
            @selection-start="clearOtherSelection('pendingList')"
            @reactivate="reactivateUser" @delete="deleteUser"
            @bulk-reactivate="bulkActivate" @bulk-delete="bulkDelete" />
        </AdminSection>
        <AdminSection title="Membres" icon="ph:users-three" :count="filterUsers(true).length">
          <UserList :key="usersKey" :users="preprocessUsers(filterUsers(true))" @open-modal="openModal" />
        </AdminSection>
      </div>

      <!-- COURS & ALERTES -->
      <div v-show="tab === 'courses'" class="flex flex-col gap-4">
        <AdminSection ref="newCourseSection" title="Nouveau cours" icon="ph:calendar-plus" collapsible
          subtitle="Visible tout de suite, masqué ou programmé.">
          <CreateCourseForm ref="courseForm" :busy="courseBusy" @create="createCourse" />
        </AdminSection>
        <AdminSection title="Cours à venir" icon="ph:calendar-check" :count="events.length">
          <EventList :events="events" :base-url="getUrl()" @edit-event="editEvent" @delete-event="deleteEvent"
            @duplicate-event="duplicateEvent" />
        </AdminSection>
        <AdminSection title="Nouvelle alerte" icon="ph:megaphone" collapsible
          subtitle="Message affiché en haut de l'app jusqu'à une date.">
          <AddAlertForm @new-alert="submitAlert" />
        </AdminSection>
        <AdminSection title="Alertes en cours" icon="ph:bell-ringing" :count="alerts.length">
          <AlertList :alerts="alerts" @delete-alert="deleteAlert" @edit-alert="editedAlert = $event" />
        </AdminSection>
      </div>

      <!-- AVERTISSEMENTS -->
      <div v-show="tab === 'discipline'" class="flex flex-col gap-4">
        <AdminSection title="Sanctions en cours" icon="ph:shield-warning">
          <SanctionedList ref="sanctioned" :base-url="getUrl()" />
        </AdminSection>
        <AdminSection title="Journal des avertissements" icon="ph:list-bullets"
          subtitle="Tout ce que l'algorithme a décidé, du plus récent au plus ancien.">
          <DisciplineLog ref="disciplineLog" :base-url="getUrl()" />
        </AdminSection>
      </div>

      <!-- INACTIFS -->
      <div v-show="tab === 'inactive'" class="flex flex-col gap-4">
        <AdminSection title="Désactivés pour inactivité" icon="ph:moon" :count="inactivityDeactivatedUsers.length"
          subtitle="Comptes sans connexion depuis plusieurs mois.">
          <BulkSelectableUserList ref="inactivityList" title="Inactifs"
            empty-text="Aucun compte désactivé pour inactivité." reactivate-label="Réactiver"
            :users="inactivityDeactivatedUsers" :can-delete="canDeleteAccounts" :busy="bulkBusy"
            @selection-start="clearOtherSelection('inactivityList')"
            @reactivate="reactivateInactivityAccount" @delete="deleteUser"
            @bulk-reactivate="bulkReactivateInactivity" @bulk-delete="bulkDelete">
            <template #details="{ user }">
              Dernière connexion : {{ user.last_login_at ? formatDate(user.last_login_at) : "jamais" }}
              · Désactivé le {{ user.deactivated_at ? formatDate(user.deactivated_at) : "—" }}
            </template>
          </BulkSelectableUserList>
        </AdminSection>
      </div>

      <!-- CLUB -->
      <div v-show="tab === 'club'" class="flex flex-col gap-4">
        <AdminSection title="Clés" icon="ph:key">
          <HolderManager :users="users" :baseUrl="getUrl()" endpoint="/keys" number-field="keyNumber"
            label-singular="Clé" label-plural="Clés" feminine icon-name="ph:key" />
        </AdminSection>
        <AdminSection title="Badges" icon="ph:identification-badge">
          <HolderManager :users="users" :baseUrl="getUrl()" endpoint="/badges" number-field="badgeNumber"
            label-singular="Badge" label-plural="Badges" icon-name="ph:identification-badge" />
        </AdminSection>
        <AdminSection title="Fédérations" icon="ph:flag">
          <FederationManager :baseUrl="getUrl()" />
        </AdminSection>
        <AdminSection v-if="getUserRole() === 2" title="Purge de fin de saison" icon="ph:warning-octagon" tone="danger"
          subtitle="Super Admin uniquement." collapsible>
          <PurgeSection :baseUrl="getUrl()" />
        </AdminSection>
      </div>

      <EditUserModal :isOpen="showModalSelectedUser" :user="selectedUser" :baseUrl="getUrl()"
        :licenses="selectedUserLicenses" :licensesLoading="licensesLoading" :licensesError="licensesError"
        :can-delete-accounts="canDeleteAccounts"
        @close="closeModalUser" @update-user="updateUser" @delete-user="deleteUser" @change-role="changeUserRole" @user-patched="onUserPatched"
        @licenses-saved="onLicensesSaved" />

      <EditEventModal :isOpen="showModal" :event="editedEvent" @close="closeModal" @save-changes="saveChanges" />

      <TheModal :isOpen="!!editedAlert" title="Modifier l'alerte" @close="editedAlert = null">
        <AddAlertForm v-if="editedAlert" :alert="editedAlert" @save-alert="updateAlert" />
      </TheModal>
    </div>
  </div>
</template>
<script>
import { formatDate, calculateAge } from "~/composables/useDateFormat";
import { useToast } from "~/composables/useToast";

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
      courseBusy: false,
      editedAlert: null,
      selectedUserLicenses: [],
      licensesLoading: false,
      licensesError: '',
      licensesCache: new Map(),
      alerts: [],
      inactivityDeactivatedUsers: [],
      bulkBusy: false,
      tab: "members",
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
    // Super Admin, ou admin à qui il a délégué le droit (lu dans la liste des
    // comptes, qui contient le sien). Le serveur revérifie à chaque suppression.
    canDeleteAccounts() {
      const role = this.getUserRole();
      if (role === 2) return true;
      if (role !== 1) return false;
      const me = this.users.find(u => u.id === this.myUserId());
      return !!me?.can_delete_accounts;
    },
    adminTabs() {
      return [
        { id: "members", label: "Membres", icon: "ph:users-three", count: this.filterUsers(false).length },
        { id: "courses", label: "Cours", icon: "ph:calendar-blank" },
        { id: "discipline", label: "Avertissements", icon: "ph:shield-warning" },
        { id: "inactive", label: "Inactifs", icon: "ph:moon", count: this.inactivityDeactivatedUsers.length },
        { id: "club", label: "Club", icon: "ph:key" },
      ];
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
      this.courseBusy = true;
      try {
        const res = await fetch(`${this.getUrl()}/events`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
          },
          body: JSON.stringify(newCourseData),
        });
        if (!res.ok) {
          this.notify(await this.serverMessage(res, "Erreur lors de la création du cours."), "error");
          return;
        }
        const created = await res.json().catch(() => ({}));
        this.notify(created.isVisible === false
          ? (created.publishAt ? "Cours créé : il sera publié automatiquement." : "Cours créé (masqué).")
          : "Cours créé et publié.");
        this.$refs.courseForm?.reset();
        this.$refs.newCourseSection?.close();
        await this.loadEvents();
      } catch (error) {
        console.error(error);
        this.notify("Erreur réseau lors de la création du cours.", "error");
      } finally {
        this.courseBusy = false;
      }
    },
    // Pré-remplit « Nouveau cours » avec ce cours, une semaine plus tard.
    duplicateEvent(event) {
      this.$refs.courseForm?.prefillFrom(event);
      this.$refs.newCourseSection?.open();
      this.$nextTick(() => {
        this.$refs.newCourseSection?.$el?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      this.notify("Formulaire pré-rempli pour la semaine suivante : vérifie et crée.", "info");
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

        this.notify("Mise à jour réussie");
        this.closeModalUser(); // ✅ c'était closeModal() (la modale d'event)
      } catch (error) {
        console.error(error);
        this.notify("Erreur lors de la mise à jour de l'utilisateur");
      }
    },
    // Method for activate user is not yet
    async reactivateUser(user) {
      try {
        const res = await fetch(`${this.getUrl()}/admin/${user.id}`, {
          method: "PATCH",
          headers: { Authorization: `Bearer ${localStorage.getItem("accessToken")}` },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        this.notify("Compte activé.");
        await this.loadAllUsers();
      } catch (error) {
        console.error(error);
        this.notify("Erreur lors de l'activation du compte.", "error");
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
          this.notify("L'utilisateur a été supprimé !");
          this.closeModalUser();
          this.loadAllUsers();
          this.loadInactivityDeactivatedUsers();
        } else {
          this.notify(await this.serverMessage(response, "Erreur lors de la suppression de l'utilisateur"), "error");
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
    // Petit message en bas de l'écran (au lieu d'une fenêtre à fermer).
    notify(message, tone) {
      const t = tone || (/erreur|impossible|échou|permission|invalide/i.test(message) ? "error" : "success");
      useToast().show(message, t, t === "error" ? 5000 : 3000);
    },
    showResult(message) {
      this.notify(message);
    },
    // Message d'erreur renvoyé par le serveur, sinon un texte par défaut.
    async serverMessage(res, fallback) {
      const body = await res.json().catch(() => null);
      const msg = Array.isArray(body?.message) ? body.message.join(" ") : body?.message;
      return msg || fallback;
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
        this.notify("Compte réactivé avec succès");
        await this.loadInactivityDeactivatedUsers();
        await this.loadAllUsers();
      } catch (error) {
        this.notify("Erreur lors de la réactivation du compte");
      }
    },
    myUserId() {
      try {
        return JSON.parse(atob(localStorage.getItem("accessToken").split(".")[1])).sub;
      } catch {
        return null;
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

                this.notify("Le rôle de l'utilisateur a été modifié avec succès");
                this.loadAllUsers(); // Corrected typo from loadAllUSers to loadAllUsers
                this.closeModalUser(); // Corrected typo from closeModal to closeModalUser
              } else {
                // Only attempt to parse JSON if there is a body
                const text = await response.text();
                responseData = text ? JSON.parse(text) : {};

                console.error("Erreur lors de la réponse de l'API :", responseData); // Log response data on error
                this.notify("Erreur lors de la modification du rôle de l'utilisateur");
              }
            } else {
              this.notify("Vous n'avez pas les permissions nécessaires pour effectuer cette action");
            }
          } else {
            throw new Error("Token JWT invalide");
          }
        } else {
          throw new Error("Token JWT introuvable dans le localStorage");
        }
      } catch (error) {
        console.error("Erreur :", error); // Log the error
        this.notify("Erreur lors de la modification du rôle de l'utilisateur ");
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

          this.notify("L'événement a été supprimé avec succès!");
        } else {
          this.notify("Erreur lors de la suppression de l'événement");
        }
      } catch (error) {
        this.notify("Erreur lors de la suppression de l'événement:");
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
      try {
        const res = await fetch(`${this.getUrl()}/events/${eventId}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
          },
          body: JSON.stringify(updatedEvent),
        });
        if (!res.ok) {
          // La modale reste ouverte : rien n'est perdu.
          this.notify(await this.serverMessage(res, "Erreur lors de la modification du cours."), "error");
          return;
        }
        this.notify("Cours modifié.");
        this.closeModal();
        await this.loadEvents();
      } catch (error) {
        console.error(error);
        this.notify("Erreur réseau lors de la modification du cours.", "error");
      }
    },
    updateUsers(sortedUsers) {
      this.users = sortedUsers;
    },
    async submitAlert(newAlertData) {
      try {
        const res = await fetch(`${this.getUrl()}/alerts`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
          },
          body: JSON.stringify(newAlertData),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        this.notify("Alerte publiée.");
        this.fetchAlerts();
      } catch (error) {
        console.error("Error adding alert:", error);
        this.notify("Erreur lors de la création de l'alerte.", "error");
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
    async updateAlert(alertId, data) {
      try {
        const res = await fetch(`${this.getUrl()}/alerts/${alertId}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${localStorage.getItem("accessToken")}`,
          },
          body: JSON.stringify(data),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        this.notify("Alerte modifiée.");
        this.editedAlert = null;
        this.fetchAlerts();
      } catch (error) {
        console.error("Erreur lors de la modification de l'alerte :", error);
        this.notify("Erreur lors de la modification de l'alerte.", "error");
      }
    },
    async deleteAlert(alertId) {
      try {
        const res = await fetch(`${this.getUrl()}/alerts/${alertId}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${localStorage.getItem("accessToken")}` },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        this.notify("Alerte supprimée.");
        this.fetchAlerts();
      } catch (error) {
        console.error("Erreur lors de la suppression de l'alerte :", error);
        this.notify("Erreur lors de la suppression de l'alerte.", "error");
      }
    },
  },
};
</script>
