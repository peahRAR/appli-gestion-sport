<template>
  <div>
    <TheSkeleton v-if="loading" />
    <div class="min-h-screen pt-3" v-else>
      <div class="mb-3 flex items-center justify-between gap-2 px-3">
        <h1 class="text-xl font-bold text-text">Prochains cours</h1>
        <StandaloneRefreshButton @refresh="initialization" />
      </div>
      <TheAlert class="mx-2 rounded-sm mb-4" :alerts="alerts" />
      <NoEvents v-if="events.length < 1" />
      <div class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        <EventCard v-for="(event, index) in formattedEvents" :key="event.id" :event="event" @open-modal="openModal"
          @participate="participate" @toggle-overflow="toggleOverflow" />
      </div>
    </div>
    <!--MODAL LISTE DES PARTICIPANTS-->
    <ParticipantsListModal v-if="showModal" :isOpen="showModal" @close="closeModal"
      :eventParticipants="eventParticipants" :eventWaitlist="eventWaitlist" :userRole="userRole" @open-details-modal="openDetailsModal" />

    <!--MODAL DETAILS PARTICIPANTS-->
    <ParticipantDetailsModal v-if="showDetailsModal" :isOpen="showDetailsModal" @close="closeDetailsModal"
      :userDetails="userDetails" />

    <!--MODAL MESSAGE D'ERREUR-->
    <TheModal v-if="showErrorModal" :isOpen="showErrorModal" @close="closeErrorModal" title="Oups">
      <p>{{ errorMessage }}</p>
    </TheModal>

    <!--CONFIRMATION DE DÉSINSCRIPTION TARDIVE (avertissement)-->
    <TheModal :isOpen="!!lateCancel" @close="lateCancel = null" title="Désinscription de dernière minute">
      <div v-if="lateCancel" class="space-y-4 text-sm">
        <p class="text-base font-semibold text-red-600">
          ⚠️ Le cours commence dans moins de 6 h : te désinscrire maintenant te donne un avertissement.
        </p>
        <p>
          Tu as actuellement <strong>{{ lateCancel.preview.strikesBefore }}/{{ lateCancel.preview.strikesForPenalty }}</strong> avertissements.
        </p>
        <p v-if="lateCancel.preview.consequence?.kind === 'penalty'" class="rounded-md bg-red-600/10 p-3 font-semibold text-red-700 dark:text-red-300">
          Ce sera ton {{ lateCancel.preview.strikesForPenalty }}e avertissement : tu seras pénalisé jusqu'au
          {{ formatDay(lateCancel.preview.consequence.penaltyUntil) }}. Pendant ce temps, tu passes après
          les autres sur les inscriptions et la liste d'attente.
        </p>
        <p v-else-if="lateCancel.preview.consequence?.kind === 'blocked'" class="rounded-md bg-red-900/10 p-3 font-semibold text-red-800 dark:text-red-300">
          Tu es déjà pénalisé : ton compte sera bloqué jusqu'au
          {{ formatDay(lateCancel.preview.consequence.blockedUntil) }} et tu seras retiré de tes autres cours.
        </p>
        <p v-else>
          Après celle-ci : {{ lateCancel.preview.consequence?.strikesAfter }}/{{ lateCancel.preview.strikesForPenalty }}.
          À {{ lateCancel.preview.strikesForPenalty }} avertissements en 3 semaines, tu es pénalisé pendant 4 semaines.
        </p>
        <p class="font-medium">Es-tu sûr de vouloir te désinscrire ?</p>
        <div class="flex flex-col gap-2 sm:flex-row-reverse">
          <button type="button" class="min-h-11 flex-1 rounded-md bg-surface-2 font-semibold border border-border"
            @click="lateCancel = null">
            Non, je reste inscrit
          </button>
          <button type="button" class="min-h-11 flex-1 rounded-md bg-red-600 font-semibold text-white"
            @click="confirmLateCancel">
            Oui, me désinscrire
          </button>
        </div>
      </div>
    </TheModal>

    <!--ALERT INFO  MODAL-->
    <AlertBubble :backgroundColor="alertColor" v-if="showAlertBubble" @click="openAlertModal" />
    <TheModal :isOpen="showAlertModal" v-if="showAlertModal" @close="closeAlertModal" title="Alerte">
      <p v-html="alertMessage"></p>
    </TheModal>
  </div>
</template>

<script>
import NoEvents from './NoEvents.vue';
import EventCard from './EventCard.vue';
import ParticipantsListModal from './ParticipantsListModal.vue';
import ParticipantDetailsModal from './ParticipantDetailsModal.vue';
import { useDiscipline, formatDay } from '~/composables/useDiscipline';
import { useToast } from '~/composables/useToast';
import AlertBubble from './AlertBubble.vue';
import { formatDate } from '~/composables/useDateFormat';

export default {
  data() {
    return {
      events: [],
      showModal: false,
      showDetailsModal: false,
      eventParticipants: [],
      eventWaitlist: [],
      userDetails: {},
      userRole: 0,
      loading: true,
      showErrorModal: false,
      showAlertModal: false,
      errorMessage: null,
      showAlertBubble: false,
      alerts: [],
      noLicense: null,
      paymentExpired: null,
      alertMessage: "", // Ajout d'un message d'alerte par défaut
      paramAlertColor1: true,
      paramAlertColor2: true,
      lateCancel: null, // { event, preview } quand une désinscription donnerait un avertissement
    };
  },
  async mounted() {
    this.checkUserRole();
    await this.initialization();
    this.checkUserAlert();
    this.fetchAlerts();
    // iOS standalone PWA: re-fetch when the app comes back from the
    // background instead of staying stuck on stale data (see plugins/refetch-on-foreground.client.ts).
    window.addEventListener("app:refresh", this.initialization);
  },
  beforeUnmount() {
    window.removeEventListener("app:refresh", this.initialization);
  },
  computed: {
    formattedEvents() {
      return this.events
        .filter((ev) => (typeof ev?.is_visible === 'boolean' ? ev.is_visible : (ev?.isVisible ?? true)) === true)
        .map(event => ({
          ...event,
          formattedDate: this.formatDate(event.date_event),
          formattedTime: this.formatTime(event.date_event),
          formattedEndTime: this.calculateEndTime(event.date_event, event.duration),
          formattedOverview: this.formatOverview(event.overview),
          formattedDuration: this.formatDuration(event.duration),
        }));
    },
    alertColor() {
      const incorrectParams = [this.paramAlertColor1, this.paramAlertColor2].filter(param => !param).length;
      if (incorrectParams === 1) {
        return 'orange';
      } else if (incorrectParams > 1) {
        return 'red';
      } else {
        return 'green'; // vous pouvez ajouter une couleur par défaut
      }
    }
  },
  methods: {
    async fetchAlerts() {
      try {
        const token = this.getToken();
        const url = this.getUrl();
        const data = await this.apiFetch(`${url}/alerts`, token);
        this.alerts = data;
      } catch (error) {
        console.error("Error fetching alerts:", error);
      }
    },
    getToken() {
      return localStorage.getItem("accessToken");
    },
    getUrl() {
      const config = useRuntimeConfig();
      return config.public.siteUrl;
    },
    async apiFetch(endpoint, token) {
      const response = await fetch(endpoint, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });
      if (!response.ok) {
        throw new Error("Failed to fetch data");
      }
      return response.json();
    },
    async initialization() {
      try {
        const userId = await this.getUserIdFromToken();
        const rawEvents = await this.loadEvents();

        if (Array.isArray(rawEvents)) {
          // ✅ Ceinture et bretelles : on garde uniquement les visibles
          const visibleOnly = rawEvents.filter(ev => (ev?.is_visible ?? true) === true);

          const eventsWithParticipation = await Promise.all(
            visibleOnly.map(async (event) => {
              if (event && event.id) {
                const { isParticipant, waitlistPosition, registrationLocked } = await this.checkParticipation(event.id, userId);
                return { ...event, isParticipating: isParticipant, waitlistPosition, registrationLocked: !!registrationLocked };
              } else {
                console.error("L'objet event ne contient pas de propriété id :", event);
                return null;
              }
            })
          );

          this.events = eventsWithParticipation.filter(event => event !== null);
        } else {
          console.error("rawEvents n'est pas un tableau :", rawEvents);
          this.events = [];
        }
      } finally {
        // Toujours sortir du chargement, même en cas d'erreur ou de liste
        // vide, pour laisser la place à l'état "Aucun cours prévu".
        this.loading = false;
      }
    },

    async loadEvents() {
      try {
        const token = this.getToken();
        const url = this.getUrl();
        // fetch() classique (pas useFetch) : useFetch met sa réponse en cache
        // par clé dérivée de l'URL — un rappel après une mutation (un cours
        // créé/modifié en admin) pouvait renvoyer l'ancienne liste en cache
        // au lieu de refaire un vrai appel réseau.
        const response = await fetch(`${url}/events`, {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return await response.json();
      } catch (error) {
        console.error("Erreur lors du chargement des événements", error);
      }
    },
    async getUserIdFromToken() {
      const token = this.getToken();
      if (token) {
        const payload = token.split(".")[1];
        const decodedPayload = atob(payload);
        const parsedPayload = JSON.parse(decodedPayload);
        return parsedPayload.sub;
      } else {
        console.error("Aucun token JWT trouvé dans le localStorage");
        return null;
      }
    },
    formatDate(dateString) {
      return formatDate(dateString);
    },
    formatTime(timeString) {
      const startTime = new Date(timeString);
      const hours = startTime.getHours();
      const minutes = startTime.getMinutes();
      return `${hours.toString().padStart(2, "0")}h${minutes.toString().padStart(2, "0")}`;
    },
    formatDuration(duration) {
      let hours = duration.hours !== undefined ? duration.hours : 0;
      let minutes = duration.minutes !== undefined ? duration.minutes : 0;
      hours = hours < 10 ? `0${hours}` : hours;
      minutes = minutes < 10 ? `0${minutes}` : minutes;
      return `${hours}h${minutes}`;
    },
    toggleOverflow(eventId) {
      const event = this.events.find(e => e.id === eventId);
      if (event) {
        event.showOverflow = !event.showOverflow;
      }
    },
    formatOverview(overview) {
      let formattedOverview = "";
      for (let i = 0; i < overview.length; i += 20) {
        formattedOverview += overview.substring(i, i + 20) + "\n";
      }
      return formattedOverview;
    },
    async openModal(event) {
      try {
        const token = this.getToken();
        const url = this.getUrl();

        const headers = {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        };
        const [participantsResponse, waitlistResponse] = await Promise.all([
          fetch(`${url}/lists-members/participants/${event.id}`, { method: "GET", headers }),
          fetch(`${url}/lists-members/waitlist/${event.id}`, { method: "GET", headers }),
        ]);

        if (!participantsResponse.ok || !waitlistResponse.ok) {
          throw new Error("Failed to fetch event participants");
        }

        this.eventParticipants = await participantsResponse.json();
        this.eventWaitlist = await waitlistResponse.json();

        this.showModal = true;
      } catch (error) {
        console.error("Error fetching event participants:", error);
      }
    },
    async openDetailsModal(participant) {
      try {
        const token = this.getToken();
        const url = this.getUrl();
        const response = await fetch(`${url}/users/${participant.id}`, {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        });
        if (!response.ok) {
          throw new Error("Failed to fetch user details");
        }
        this.userDetails = await response.json();
        this.showDetailsModal = true;
      } catch (error) {
        console.error("Error fetching user details:", error);
      }
    },
    closeModal() {
      this.showModal = false;
    },
    closeDetailsModal() {
      this.showDetailsModal = false;
    },

    //Gestion de participation a un event
    setBusy(event, busy) {
      const target = this.events.find(e => e.id === event.id);
      if (target) target.busy = busy;
    },
    async participate(event, value) {
      if (event.busy) return; // anti double-tap
      // Se désinscrire d'une place (pas de la liste d'attente) : on vérifie
      // d'abord auprès du serveur si ça donnerait un avertissement.
      if (!value && event.isParticipating === true) {
        this.setBusy(event, true);
        const preview = await this.fetchCancelPreview(event);
        this.setBusy(event, false);
        if (preview?.wouldStrike) {
          this.lateCancel = { event, preview };
          return;
        }
      }
      await this.sendParticipation(event, value);
    },
    async confirmLateCancel() {
      const { event } = this.lateCancel;
      this.lateCancel = null;
      await this.sendParticipation(event, false);
    },
    async fetchCancelPreview(event) {
      try {
        const userId = await this.getUserIdFromToken();
        const res = await fetch(`${this.getUrl()}/lists-members/${event.id}/${userId}/cancel-preview`, {
          headers: { Authorization: `Bearer ${this.getToken()}` },
        });
        return res.ok ? await res.json() : null;
      } catch {
        return null;
      }
    },
    async sendParticipation(event, value) {
      this.setBusy(event, true);
      try {
        const token = this.getToken();
        const url = this.getUrl();
        const userId = await this.getUserIdFromToken();

        const response = await fetch(`${url}/lists-members/${event.id}/${userId}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ isParticipant: value }),
        });
        if (!response.ok) {
          const body = await response.json().catch(() => ({}));
          throw new Error(body.message || "La mise à jour de ton inscription a échoué. Réessaie.");
        }

        const state = await response.json();
        const index = this.events.findIndex(e => e.id === event.id);
        if (index !== -1) {
          this.events[index].isParticipating = state.isParticipant;
          this.events[index].waitlistPosition = state.waitlistPosition;
          this.events[index].places = state.places;
        }
        const { show } = useToast();
        if (state.isParticipant) show("C'est noté, tu es inscrit !");
        else if (state.waitlistPosition != null) show(`Ajouté à la liste d'attente (n°${state.waitlistPosition})`, "info");
        else if (event.waitlistPosition != null) show("Tu as quitté la liste d'attente", "info");
        else show("Tu es désinscrit", "info");
      } catch (error) {
        console.error("Error updating participation status:", error);
        this.errorMessage = error.message;
        this.showErrorModal = true;
      } finally {
        this.setBusy(event, false);
        // Avertissement / pénalité éventuels : met à jour la pastille.
        useDiscipline().refresh();
      }
    },

    async checkParticipation(eventId, userId) {
      const token = this.getToken();
      const url = this.getUrl();
      try {
        const response = await fetch(
          `${url}/lists-members/${eventId}/${userId}`,
          {
            method: "GET",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
          }
        );

        if (!response.ok) {
          throw new Error("Failed to fetch participation data");
        }

        const contentType = response.headers.get("content-type");
        if (contentType && contentType.includes("application/json")) {
          return await response.json();
        } else {
          throw new Error("Response does not contain valid JSON data");
        }
      } catch (error) {
        console.error("Error checking participation:", error);
        return { isParticipant: false, waitlistPosition: null };
      }
    },
    calculateEndTime(startTime, duration) {
      const startDate = new Date(startTime);
      const totalMinutes = (duration.hours || 0) * 60 + (duration.minutes || 0);
      const endTime = new Date(startDate.getTime() + totalMinutes * 60000);
      return this.formatTime(endTime);
    },
    checkUserRole() {
      const token = localStorage.getItem("accessToken");
      if (token) {
        const payload = token.split(".")[1];
        const decodedPayload = atob(payload);
        const parsedPayload = JSON.parse(decodedPayload);
        this.userRole = parsedPayload.role;
      }
    },

    async fetchUserLicenses(userId) {
      const token = this.getToken();
      const url = this.getUrl();
      const res = await fetch(`${url}/users/${userId}/licenses`, {
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
      if (!res.ok) throw new Error('Failed to fetch user licenses');
      return res.json();
    },

    async checkUserAlert() {
      try {
        const token = localStorage.getItem("accessToken");
        const userId = await this.getUserIdFromToken();
        const url = this.getUrl();

        // reset du message à chaque appel
        this.alertMessage = "";
        this.paramAlertColor1 = true;
        this.paramAlertColor2 = true;

        // 1) Récup user (pour la date de paiement)
        const response = await fetch(`${url}/users/${userId}`, {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        });
        if (!response.ok) throw new Error("Failed to fetch user data");
        const userData = await response.json();

        // 2) Récup licences (nouveau système)
        const licenses = await this.fetchUserLicenses(userId);

        // On considère “licence présente” si au moins UNE licence non-LEGACY existe
        // et qu’on a un numéro (number_plain si dispo, sinon fallback sur number_encrypted.data)
        const hasModernLicense = Array.isArray(licenses) && licenses.some(l =>
          l?.federation?.code !== 'LEGACY' && (!!l?.number_plain || !!l?.number_encrypted?.data)
        );

        this.noLicense = !hasModernLicense;

        // Payment expiré (on ne force pas si la date est absente/invalid)
        let paymentExpired = false;
        if (userData?.date_end_pay) {
          const end = new Date(userData.date_end_pay);
          if (!isNaN(end)) paymentExpired = end < new Date();
        }
        this.paymentExpired = paymentExpired;

        // Messages + couleurs
        if (this.noLicense) {
          this.alertMessage += "• Aucun numéro de licence renseigné. <br>";
          this.paramAlertColor1 = false;
        }
        if (this.paymentExpired) {
          this.alertMessage += "• Votre paiement a expiré, merci de prendre contact avec la trésorerie. <br>";
          this.paramAlertColor2 = false;
        }

        // Affichage bulle si au moins une alerte
        this.showAlertBubble = this.noLicense || this.paymentExpired;
      } catch (error) {
        console.error("Error checking user alert:", error);
        // En cas d'erreur, on n’affiche pas d’alerte “fausse”
        this.showAlertBubble = false;
      }
    },

    async fetchUserDetails(userId) {
      const token = this.getToken();
      const url = this.getUrl();
      const response = await fetch(`${url}/users/${userId}`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      });
      if (!response.ok) {
        throw new Error("Failed to fetch user details");
      }
      return response.json();
    },
    triggerErrorModal(error) {
      this.errorMessage = error.message;
      this.showErrorModal = true;
    },
    formatDay(value) {
      return formatDay(value);
    },
    closeErrorModal() {
      this.showErrorModal = false;
    },
    openAlertModal() {
      this.showAlertModal = true;
    },
    closeAlertModal() {
      this.showAlertModal = false;
    },
  },
};
</script>