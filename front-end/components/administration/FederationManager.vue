<template>
  <div>
    <p v-if="error" class="mb-3 rounded-lg bg-red-600/10 p-3 text-sm text-red-700 dark:text-red-300">{{ error }}</p>
    <p v-if="loading && feds.length === 0" class="py-4 text-center text-sm text-text-muted">Chargement…</p>
    <p v-else-if="feds.length === 0" class="py-4 text-center text-sm text-text-muted">Aucune fédération.</p>

    <ul class="flex flex-col gap-2">
      <li v-for="f in feds" :key="f.id" class="rounded-xl border border-border p-3">
        <form v-if="editingId === f.id" class="flex flex-col gap-2" @submit.prevent="saveEdit(f)">
          <label :for="`fed-name-${f.id}`" class="ui-label">Nom de {{ f.code }}</label>
          <input :id="`fed-name-${f.id}`" v-model="editName" type="text" class="ui-input" />
          <div class="flex gap-2">
            <button type="button" class="ui-btn ui-btn-secondary flex-1" :disabled="loading" @click="cancelEdit">Annuler</button>
            <button type="submit" class="ui-btn ui-btn-primary flex-1" :disabled="loading || !editName.trim()">Enregistrer</button>
          </div>
        </form>
        <div v-else class="flex items-center gap-2">
          <span class="ui-chip shrink-0 bg-bg font-mono text-text">{{ f.code }}</span>
          <span class="min-w-0 flex-1 text-sm">{{ f.name }}</span>
          <button type="button" class="ui-icon-btn" :disabled="loading" :aria-label="`Modifier ${f.code}`" @click="startEdit(f)">
            <Icon name="ph:pencil-simple" class="h-5 w-5" aria-hidden="true" />
          </button>
          <button type="button" class="ui-icon-btn ui-icon-btn-danger" :disabled="loading" :aria-label="`Supprimer ${f.code}`"
            @click="askDelete(f)">
            <Icon name="ph:trash" class="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </li>
    </ul>

    <details class="mt-3 rounded-xl border border-border">
      <summary class="flex min-h-11 cursor-pointer items-center gap-2 px-3 text-sm font-semibold">
        <Icon name="ph:plus" aria-hidden="true" /> Ajouter une fédération
      </summary>
      <form class="flex flex-col gap-3 px-3 pb-3" @submit.prevent="createFed">
        <div>
          <label for="fed-code" class="ui-label">Code (unique, ex. FSGT)</label>
          <input id="fed-code" v-model="createForm.code" type="text" maxlength="16" required class="ui-input uppercase tracking-wider"
            placeholder="FMMAF" @input="createForm.code = createForm.code.toUpperCase().replace(/\s+/g, '')" />
        </div>
        <div>
          <label for="fed-name" class="ui-label">Nom</label>
          <input id="fed-name" v-model="createForm.name" type="text" required class="ui-input"
            placeholder="Fédération Française de MMA" />
        </div>
        <button type="submit" class="ui-btn ui-btn-primary"
          :disabled="loading || !createForm.code.trim() || !createForm.name.trim()">Créer</button>
      </form>
    </details>

    <TheModal :isOpen="!!confirmTarget" title="Supprimer la fédération ?" @close="confirmTarget = null">
      <div v-if="confirmTarget" class="space-y-4 text-sm">
        <p><strong>{{ confirmTarget.name }}</strong> ({{ confirmTarget.code }}) sera supprimée.</p>
        <div class="flex gap-2">
          <button type="button" class="ui-btn ui-btn-secondary flex-1" :disabled="loading" @click="confirmTarget = null">Annuler</button>
          <button type="button" class="ui-btn ui-btn-danger flex-1" :disabled="loading" @click="doDelete">Supprimer</button>
        </div>
      </div>
    </TheModal>
  </div>
</template>

<script>
import { useToast } from '~/composables/useToast'

export default {
  name: 'FederationsManager',
  props: {
    baseUrl: { type: String, required: true }, // ex: https://api.monsite.tld
  },
  data() {
    return {
      feds: [],
      loading: false,
      error: null,
      success: null,
      editingId: null,
      editName: '',
      confirmTarget: null,
      createForm: { code: '', name: '' },
    }
  },
  methods: {
    authHeaders() {
      const token = localStorage.getItem('accessToken')
      return token ? { Authorization: `Bearer ${token}` } : {}
    },

    async fetchFeds() {
      try {
        this.loading = true
        this.error = null
        const res = await fetch(`${this.baseUrl}/users/federations`)
        if (!res.ok) throw new Error('Erreur au chargement des fédérations')
        this.feds = await res.json()
      } catch (e) {
        this.error = e?.message || 'Erreur au chargement'
      } finally {
        this.loading = false
      }
    },

    startEdit(f) {
      this.editingId = f.id
      this.editName = f.name
      this.success = null
      this.error = null
    },
    cancelEdit() {
      this.editingId = null
      this.editName = ''
    },
    async saveEdit(f) {
      if (!this.editingId) return
      try {
        this.loading = true
        this.error = null
        this.success = null

        const res = await fetch(`${this.baseUrl}/admin/federations/${f.id}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            ...this.authHeaders(),
          },
          body: JSON.stringify({ name: this.editName }),
        })
        if (!res.ok) {
          const msg = await res.text()
          throw new Error(msg || 'Échec de la mise à jour')
        }
        // MAJ locale
        const idx = this.feds.findIndex(x => x.id === f.id)
        if (idx >= 0) this.feds[idx] = { ...f, name: this.editName }
        useToast().show('Fédération mise à jour.')
        this.cancelEdit()
      } catch (e) {
        this.error = e?.message || 'Échec de la mise à jour'
      } finally {
        this.loading = false
      }
    },

    askDelete(f) {
      this.confirmTarget = f
    },
    async doDelete() {
      const f = this.confirmTarget
      if (!f) return
      try {
        this.loading = true
        this.error = null
        this.success = null

        const res = await fetch(`${this.baseUrl}/admin/federations/${f.id}`, {
          method: 'DELETE',
          headers: { ...this.authHeaders() },
        })
        if (!res.ok) {
          const msg = await res.text()
          throw new Error(msg || 'Échec de la suppression')
        }
        this.feds = this.feds.filter(x => x.id !== f.id)
        useToast().show('Fédération supprimée.')
      } catch (e) {
        this.error = e?.message || 'Échec de la suppression'
      } finally {
        this.loading = false
        this.confirmTarget = null
      }
    },

    async createFed() {
      try {
        this.loading = true
        this.error = null
        this.success = null

        const payload = {
          code: this.createForm.code.trim().toUpperCase(),
          name: this.createForm.name.trim(),
        }
        if (!payload.code || !payload.name) {
          this.error = 'Code et nom requis.'
          return
        }

        const res = await fetch(`${this.baseUrl}/admin/federations`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...this.authHeaders(),
          },
          body: JSON.stringify(payload),
        })
        if (!res.ok) {
          const msg = await res.text()
          throw new Error(msg || 'Échec de la création')
        }
        const created = await res.json()
        this.feds.unshift(created)
        useToast().show('Fédération créée.')
        this.createForm = { code: '', name: '' }
      } catch (e) {
        this.error = e?.message || 'Échec de la création'
      } finally {
        this.loading = false
      }
    },
  },
  async mounted() {
    await this.fetchFeds()
  },
}
</script>
