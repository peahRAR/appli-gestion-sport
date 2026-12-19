<template>
    <div>
        <p v-if="holders.length === 0" class="py-2 text-sm text-text-muted">
            Aucun{{ feminine ? 'e' : '' }} {{ labelSingular.toLowerCase() }} n'a encore été attribué{{ feminine ? 'e' : '' }}.
        </p>

        <ul v-else class="mb-3 flex flex-col gap-2">
            <li v-for="(holder, index) in holders" :key="holder.id || `new-${index}`" class="flex items-center gap-2">
                <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-bg font-bold"
                    :aria-label="`${labelSingular} n°${index + 1}`">{{ index + 1 }}</span>
                <select v-model="holder.userId" class="ui-input min-w-0 flex-1"
                    :aria-label="`Titulaire ${labelSingular.toLowerCase()} n°${index + 1}`" @change="saveHolder(holder)">
                    <option disabled value="">Choisir un membre…</option>
                    <option v-for="user in sortedUsers" :value="user.id" :key="user.id">
                        {{ user.firstname }} {{ user.name }}
                    </option>
                </select>
                <button type="button" class="ui-icon-btn ui-icon-btn-danger" :aria-label="`Retirer ${labelSingular.toLowerCase()} n°${index + 1}`"
                    @click="confirmRemove(index)">
                    <Icon name="ph:trash" class="h-5 w-5" aria-hidden="true" />
                </button>
            </li>
        </ul>

        <button type="button" class="ui-btn ui-btn-secondary w-full" @click="addHolder">
            <Icon :name="iconName" aria-hidden="true" />
            Ajouter {{ feminine ? 'une' : 'un' }} {{ labelSingular.toLowerCase() }}
        </button>
    </div>
</template>

<script>
import { useToast } from '~/composables/useToast';
import { useDialog } from '~/composables/useDialog';

export default {
    name: 'HolderManager',
    props: {
        users: {
            type: Array,
            required: true,
        },
        baseUrl: {
            type: String,
            required: true,
        },
        // e.g. "/keys" or "/badges"
        endpoint: {
            type: String,
            required: true,
        },
        // e.g. "keyNumber" or "badgeNumber" — the numeric field name on the entity
        numberField: {
            type: String,
            required: true,
        },
        // e.g. "Clé" / "Badge" (singular) — used in headers and messages
        labelSingular: {
            type: String,
            required: true,
        },
        // e.g. "Clés" / "Badges" (plural) — used in the section title
        labelPlural: {
            type: String,
            required: true,
        },
        // Accords : « une clé attribuée » / « un badge attribué ».
        feminine: {
            type: Boolean,
            default: false,
        },
        iconName: {
            type: String,
            default: 'material-symbols:key-outline',
        },
    },
    data() {
        return {
            holders: [], // Liste des clés/badges assignés
        };
    },
    computed: {
        sortedUsers() {
            return [...this.users].sort((a, b) =>
                `${a.firstname} ${a.name}`.localeCompare(`${b.firstname} ${b.name}`, 'fr', { sensitivity: 'base' }));
        },
    },
    methods: {
        async fetchHolders() {
            try {
                const token = localStorage.getItem("accessToken");
                const response = await fetch(`${this.baseUrl}${this.endpoint}`, {
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    }
                });
                if (!response.ok) throw new Error(`Erreur lors de la récupération des ${this.labelPlural.toLowerCase()}`);
                const data = await response.json();
                this.holders = data.map(item => ({
                    id: item.id,
                    userId: item.user ? item.user.id : '',
                }));
            } catch (error) {
                console.error(error);
                useDialog().alert(`Impossible de récupérer la liste des ${this.labelPlural.toLowerCase()}.`, { tone: 'error' });
            }
        },
        addHolder() {
            this.holders.push({
                id: null, // Identifiant nul pour les nouvelles entrées
                userId: '',
            });
        },
        async saveHolder(holder) {
            const token = localStorage.getItem("accessToken");

            if (!holder.userId) {
                useDialog().alert('Choisis d\'abord un membre.');
                return;
            }

            try {
                let response;
                const body = { userId: holder.userId };
                if (!holder.id) {
                    body[this.numberField] = this.holders.length;
                }

                if (holder.id) {
                    response = await fetch(`${this.baseUrl}${this.endpoint}/${holder.id}`, {
                        method: 'PATCH',
                        headers: {
                            'Authorization': `Bearer ${token}`,
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify(body),
                    });
                } else {
                    response = await fetch(`${this.baseUrl}${this.endpoint}`, {
                        method: 'POST',
                        headers: {
                            'Authorization': `Bearer ${token}`,
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify(body),
                    });
                }

                if (!response.ok) {
                    const errorData = await response.json();
                    console.error('Erreur lors de la sauvegarde:', errorData);
                    useDialog().alert(`L'enregistrement a échoué (erreur ${response.status}). Réessaie.`, { tone: 'error' });
                    return;
                }

                const saved = await response.json();
                if (!holder.id) {
                    holder.id = saved.id;
                }
                useToast().show(`${this.labelSingular} enregistré${this.feminine ? 'e' : ''}.`);
            } catch (error) {
                console.error('Erreur lors de la sauvegarde:', error);
                useDialog().alert('Une erreur est survenue lors de l\'enregistrement.', { tone: 'error' });
            }
        },
        async confirmRemove(index) {
            const holder = this.holders[index];
            const user = this.users.find(u => u.id === holder.userId);
            const who = user ? ` (${user.firstname} ${user.name})` : '';
            if (!holder.id || await useDialog().confirm(`Retirer ${this.feminine ? 'la' : 'le'} ${this.labelSingular.toLowerCase()} n°${index + 1}${who} ?`, { danger: true, confirmLabel: 'Retirer' })) {
                this.removeHolder(index);
            }
        },
        async removeHolder(index) {
            const token = localStorage.getItem("accessToken");
            const holder = this.holders[index];

            if (holder.id) {
                try {
                    const response = await fetch(`${this.baseUrl}${this.endpoint}/remove/${holder.id}`, {
                        method: 'DELETE',
                        headers: {
                            'Authorization': `Bearer ${token}`,
                            'Content-Type': 'application/json'
                        }
                    });

                    if (!response.ok) {
                        const errorData = await response.json();
                        console.error('Erreur lors de la suppression:', errorData);
                        useDialog().alert(`La suppression a échoué (erreur ${response.status}). Réessaie.`, { tone: 'error' });
                        return;
                    }

                    this.holders.splice(index, 1);
                } catch (error) {
                    console.error('Erreur lors de la suppression:', error);
                    useDialog().alert('Une erreur est survenue lors de la suppression.', { tone: 'error' });
                }
            } else {
                this.holders.splice(index, 1);
            }
        },
    },
    async mounted() {
        await this.fetchHolders();
    },
};
</script>
