<template>
  <div v-if="isSuperAdmin">
    <p class="text-sm text-text-muted mb-4">
      Vide définitivement le numéro de licence ou les dates de
      paiement de <strong>tous les adhérents</strong>. Les comptes et le reste de leurs informations
      ne sont pas touchés.
    </p>
    <div class="flex flex-col gap-2">
      <button type="button" class="ui-btn ui-btn-secondary border-red-600/40 text-red-600 dark:text-red-400" @click="openConfirm('licenses')">
        <Icon name="ph:identification-card" aria-hidden="true" /> Purger toutes les licences
      </button>
      <button type="button" class="ui-btn ui-btn-secondary border-red-600/40 text-red-600 dark:text-red-400" @click="openConfirm('payments')">
        <Icon name="ph:currency-eur" aria-hidden="true" /> Purger tous les paiements
      </button>
    </div>

    <TheModal :isOpen="pendingAction !== null" title="Confirmer la purge" @close="cancel">
      <div class="flex flex-col items-center gap-4">
        <p class="text-center">
          Cette action est <strong>irréversible</strong> et va vider
          <strong>{{ pendingAction === 'licenses' ? 'le numéro de licence' : 'les dates de paiement' }}</strong>
          de tous les adhérents.
        </p>
        <p class="text-center text-sm">
          Tapez <strong>PURGER</strong> pour confirmer.
        </p>
        <input v-model="confirmationInput" type="text" autocapitalize="characters" aria-label="Confirmation"
          class="ui-input text-center" placeholder="PURGER" />
        <div class="flex w-full gap-2">
          <button type="button" class="ui-btn ui-btn-secondary flex-1" @click="cancel">Annuler</button>
          <button type="button" class="ui-btn ui-btn-danger flex-1" :disabled="confirmationInput !== 'PURGER' || isPurging"
            @click="confirmPurge">
            {{ isPurging ? 'Purge en cours…' : 'Purger' }}
          </button>
        </div>
      </div>
    </TheModal>
  </div>
</template>

<script>
import { useToast } from '~/composables/useToast';

export default {
  name: 'PurgeSection',
  props: {
    baseUrl: {
      type: String,
      required: true,
    },
  },
  data() {
    return {
      pendingAction: null, // 'licenses' | 'payments' | null
      confirmationInput: '',
      isPurging: false,
    };
  },
  computed: {
    isSuperAdmin() {
      return this.getUserRole() === 2;
    },
  },
  methods: {
    getUserRole() {
      const token = localStorage.getItem("accessToken");
      if (!token) return null;
      const parts = token.split(".");
      if (parts.length !== 3) return null;
      try {
        return JSON.parse(atob(parts[1])).role;
      } catch {
        return null;
      }
    },
    openConfirm(action) {
      this.pendingAction = action;
      this.confirmationInput = '';
    },
    cancel() {
      this.pendingAction = null;
      this.confirmationInput = '';
    },
    async confirmPurge() {
      if (this.confirmationInput !== 'PURGER' || !this.pendingAction) return;
      const token = localStorage.getItem("accessToken");
      const action = this.pendingAction;
      this.isPurging = true;
      try {
        const response = await fetch(`${this.baseUrl}/admin/purge/${action}`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        });
        if (!response.ok) {
          throw new Error(`Erreur ${response.status}`);
        }
        const result = await response.json();
        useToast().show(`Purge effectuée : ${result.affectedCount} enregistrement(s) vidé(s).`, 'success', 5000);
      } catch (error) {
        console.error('Erreur lors de la purge:', error);
        useToast().show("Une erreur est survenue pendant la purge.", 'error', 5000);
      } finally {
        this.isPurging = false;
        this.pendingAction = null;
        this.confirmationInput = '';
      }
    },
  },
};
</script>
