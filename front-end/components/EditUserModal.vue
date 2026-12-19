<template>
    <TheModal :isOpen="isOpen" :title="null" :showClose="true" @close="close">
        <div class="flex flex-col gap-5">
            <!-- En-tête : photo modifiable, nom, email, rôle -->
            <header class="flex flex-col items-center gap-2 pt-2 text-center">
                <UploadAvatar :key="user?.id" :user-avatar="user?.avatar" @avatarSaved="onAvatarSaved" />
                <h2 class="flex items-center justify-center gap-1.5 text-xl font-bold">
                    <UserNameWithGrade :user="headerUser" />
                </h2>
                <p class="break-all text-sm text-text-muted">{{ user?.email || "Email non renseigné" }}</p>
                <span v-if="user?.role === 2" class="ui-chip bg-accent/15 text-accent">Super admin</span>
                <span v-else-if="user?.role === 1" class="ui-chip bg-accent/15 text-accent">Admin</span>
            </header>

            <!-- Identité (modifiable par les admins) -->
            <section class="flex flex-col gap-3">
                <h3 class="section-title">Identité</h3>
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label for="eu-firstname" class="ui-label">Prénom</label>
                        <input id="eu-firstname" v-model.trim="localUser.firstname" type="text" class="ui-input" />
                    </div>
                    <div>
                        <label for="eu-name" class="ui-label">Nom</label>
                        <input id="eu-name" v-model.trim="localUser.name" type="text" class="ui-input" />
                    </div>
                </div>
                <div>
                    <label for="eu-birthday" class="ui-label">
                        Date de naissance
                        <span v-if="localUser.birthday" class="font-normal text-text-muted">· {{ ageLabel }}</span>
                    </label>
                    <input id="eu-birthday" v-model="localUser.birthday" type="date" :max="todayISO" class="ui-input" />
                </div>
                <div>
                    <span class="ui-label" id="eu-gender">Sexe</span>
                    <div class="grid grid-cols-2 gap-2" role="radiogroup" aria-labelledby="eu-gender">
                        <button type="button" role="radio" :aria-checked="localUser.gender === true"
                            class="ui-btn border" :class="localUser.gender === true ? 'border-accent bg-accent text-accent-fg' : 'border-border bg-surface'"
                            @click="localUser.gender = true">Homme</button>
                        <button type="button" role="radio" :aria-checked="localUser.gender === false"
                            class="ui-btn border" :class="localUser.gender === false ? 'border-accent bg-accent text-accent-fg' : 'border-border bg-surface'"
                            @click="localUser.gender = false">Femme</button>
                    </div>
                </div>
            </section>

            <!-- Cotisation -->
            <section class="flex flex-col gap-3">
                <h3 class="section-title">
                    Cotisation
                    <span v-if="paymentLate" class="ui-chip bg-red-600/15 normal-case tracking-normal text-red-700 dark:text-red-300">expirée</span>
                    <span v-else class="ui-chip bg-green-600/15 normal-case tracking-normal text-green-800 dark:text-green-300">à jour</span>
                </h3>
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label for="eu-paid" class="ui-label">Payée le</label>
                        <input id="eu-paid" v-model="localUser.date_payment" type="date" class="ui-input" />
                    </div>
                    <div>
                        <label for="eu-paid-end" class="ui-label">Valable jusqu'au</label>
                        <input id="eu-paid-end" v-model="localUser.date_end_pay" type="date" class="ui-input" />
                    </div>
                </div>
            </section>

            <!-- Licences (enregistrées à part) -->
            <section class="flex flex-col gap-2">
                <LicenseEditor v-if="user?.id" :key="user.id" :userId="user.id" :baseUrl="baseUrl"
                    :licenses="licensesForDisplay" @saved="$emit('licenses-saved')" />
                <p v-if="licensesLoading" class="text-sm text-text-muted">Chargement…</p>
                <p v-if="licensesError" class="text-sm text-red-600">{{ licensesError }}</p>
            </section>

            <!-- Grade / formation FMMAF — uniquement si licencié FMMAF -->
            <section v-if="user?.hasFmmafLicense" class="flex flex-col gap-3">
                <h3 class="section-title">FMMAF</h3>
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label for="grade" class="ui-label">Grade</label>
                        <select id="grade" v-model="localUser.grade" class="ui-input">
                            <option v-for="g in gradeValues" :key="g" :value="g">{{ gradeLabel(g) }}</option>
                        </select>
                    </div>
                    <div>
                        <label for="formation" class="ui-label">Formation</label>
                        <select id="formation" v-model="localUser.formation" class="ui-input">
                            <option v-for="f in formationValues" :key="f" :value="f">{{ formationLabel(f) }}</option>
                        </select>
                    </div>
                </div>
            </section>

            <!-- Coordonnées (lecture seule, renseignées par le membre) -->
            <section>
                <h3 class="section-title mb-2">Coordonnées</h3>
                <dl class="divide-y divide-border rounded-xl border border-border">
                    <div v-for="row in contactRows" :key="row.label" class="flex min-h-11 items-center justify-between gap-3 px-3 py-2">
                        <dt class="text-sm text-text-muted">{{ row.label }}</dt>
                        <dd class="text-right text-sm font-semibold">
                            <a v-if="row.tel" :href="`tel:${row.tel}`" class="inline-flex items-center gap-1 text-accent underline-offset-2 hover:underline">
                                <Icon name="ph:phone" aria-hidden="true" />{{ row.value }}
                            </a>
                            <template v-else>{{ row.value }}</template>
                        </dd>
                    </div>
                </dl>
            </section>

            <!-- Activité -->
            <section>
                <h3 class="section-title mb-2">Activité</h3>
                <dl class="divide-y divide-border rounded-xl border border-border">
                    <div class="flex min-h-11 items-center justify-between gap-3 px-3 py-2">
                        <dt class="text-sm text-text-muted">Dernière connexion</dt>
                        <dd class="text-sm font-semibold">{{ user?.last_login_at ? formatDate(user.last_login_at) : "Jamais" }}</dd>
                    </div>
                    <div class="flex min-h-11 items-center justify-between gap-3 px-3 py-2">
                        <dt class="text-sm text-text-muted">Dernière inscription à un cours</dt>
                        <dd class="text-sm font-semibold">{{ user?.last_course_registration_at ? formatDate(user.last_course_registration_at) : "Jamais" }}</dd>
                    </div>
                </dl>
            </section>

            <!-- Fiabilité (avertissements, pénalité) -->
            <ReliabilityCard title="Fiabilité" :report="reliability" :loading="reliabilityLoading" :show-rules="false" />

            <!-- Droits délégués : Super Admin uniquement -->
            <section v-if="getUserRole() === 2" class="flex flex-col gap-2">
                <h3 class="section-title">Droits</h3>
                <label class="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl border border-border p-3">
                    <span>
                        <span class="block font-semibold">Peut signaler les absences</span>
                        <span class="block text-xs text-text-muted">
                            Donne accès à la page « Absences » pour donner un avertissement aux inscrits non venus.
                        </span>
                    </span>
                    <input type="checkbox" class="h-6 w-6 shrink-0 accent-blue-600" :checked="!!user?.can_mark_absence"
                        :disabled="permissionSaving" @change="toggleAbsencePermission($event.target.checked)" />
                </label>
                <label class="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl border border-border p-3">
                    <span>
                        <span class="block font-semibold">Peut gérer le tutoriel</span>
                        <span class="block text-xs text-text-muted">
                            Ajouter, modifier et classer les techniques et catégories du tutoriel. Aucun autre droit.
                        </span>
                    </span>
                    <input type="checkbox" class="h-6 w-6 shrink-0 accent-blue-600" :checked="!!user?.can_edit_tutorials"
                        :disabled="permissionSaving" @change="toggleTutorialPermission($event.target.checked)" />
                </label>
                <!-- Suppression de comptes : délégable à un admin uniquement -->
                <label v-if="user?.role === 1"
                    class="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-xl border border-border p-3">
                    <span>
                        <span class="block font-semibold">Peut supprimer des comptes</span>
                        <span class="block text-xs text-text-muted">
                            Supprimer définitivement des comptes de membres, un par un ou en groupe. Jamais ceux des admins.
                        </span>
                    </span>
                    <input type="checkbox" class="h-6 w-6 shrink-0 accent-blue-600" :checked="!!user?.can_delete_accounts"
                        :disabled="permissionSaving" @change="toggleDeletePermission($event.target.checked)" />
                </label>
                <p v-if="permissionError" class="text-sm text-red-600">{{ permissionError }}</p>
                <button v-if="user?.role != 2" type="button" class="ui-btn ui-btn-secondary"
                    @click="toggleUserRole(user.id)">
                    <Icon :name="user?.role === 0 ? 'ph:shield-plus' : 'ph:shield-slash'" aria-hidden="true" />
                    {{ user?.role === 0 ? "Passer admin" : "Retirer les droits admin" }}
                </button>
            </section>

            <button v-if="canDeleteThisAccount" type="button" class="ui-btn text-red-600 hover:bg-red-600/10 dark:text-red-400"
                @click="confirmDelete">
                <Icon name="ph:trash" aria-hidden="true" /> Supprimer ce compte
            </button>

            <!-- Enregistrer : toujours à portée de pouce -->
            <div class="sticky bottom-0 -mx-5 -mb-5 border-t border-border bg-surface p-3"
                style="padding-bottom: max(0.75rem, env(safe-area-inset-bottom))">
                <button type="button" class="ui-btn ui-btn-primary w-full" @click="emitUpdate">
                    <Icon name="ph:floppy-disk" aria-hidden="true" /> Enregistrer
                </button>
            </div>
        </div>
    </TheModal>
</template>


<script>
import TheModal from "@/components/TheModal.vue";
import { useDialog } from "~/composables/useDialog";
import { formatDate, formatBirthday } from "~/composables/useDateFormat";
import { GRADE_VALUES, FORMATION_VALUES, gradeLabel, formationLabel } from "~/utils/fmmaf";

export default {
    name: "EditUserModal",
    components: {
        TheModal,
    },
    props: {
        isOpen: { type: Boolean, required: true },
        user: { type: Object, default: () => ({}) },
        baseUrl: { type: String, required: true },
        // Fournis-les depuis le parent si tu veux afficher les licences
        licenses: { type: Array, default: () => [] },
        licensesLoading: { type: Boolean, default: false },
        licensesError: { type: String, default: "" },
        // Super Admin, ou admin à qui il a délégué le droit (comptes de membres uniquement).
        canDeleteAccounts: { type: Boolean, default: false },
    },
    emits: ["close", "update-user", "delete-user", "change-role", "licenses-saved", "user-patched"],
    data() {
        return {
            // on édite des champs sans muter directement la prop user
            localUser: {
                firstname: this.user?.firstname || "",
                name: this.user?.name || "",
                gender: typeof this.user?.gender === "boolean" ? this.user.gender : null,
                birthday: this.toInputDate(this.user?.birthday) || "",
                date_payment: this.toInputDate(this.user?.date_payment) || "",
                date_end_pay: this.toInputDate(this.user?.date_end_pay) || "",
                grade: this.user?.grade || "blanc",
                formation: this.user?.formation || "aucune",
            },
            avatarBlob: null,
            reliability: null,
            reliabilityLoading: false,
            permissionSaving: false,
            permissionError: "",
            gradeValues: GRADE_VALUES,
            formationValues: FORMATION_VALUES,
        };
    },
    watch: {
        "user.id": {
            immediate: true,
            handler(id) {
                if (id) this.loadReliability(id);
            },
        },
        // si l’utilisateur change, on resynchronise le formulaire
        user: {
            deep: true,
            immediate: true,
            handler(u) {
                this.localUser = {
                    firstname: u?.firstname || "",
                    name: u?.name || "",
                    gender: typeof u?.gender === "boolean" ? u.gender : null,
                    birthday: this.toInputDate(u?.birthday) || "",
                    date_payment: this.toInputDate(u?.date_payment) || "",
                    date_end_pay: this.toInputDate(u?.date_end_pay) || "",
                    grade: u?.grade || "blanc",
                    formation: u?.formation || "aucune",
                };
                this.avatarBlob = null;
            },
        },
    },
    computed: {
        canDeleteThisAccount() {
            if (!this.canDeleteAccounts || !this.user?.id) return false;
            return this.getUserRole() === 2 || (this.user.role ?? 0) === 0;
        },
        todayISO() {
            return this.toInputDate(new Date());
        },
        ageLabel() {
            const b = new Date(this.localUser.birthday);
            if (isNaN(b)) return "";
            const now = new Date();
            let age = now.getFullYear() - b.getFullYear();
            if (now < new Date(now.getFullYear(), b.getMonth(), b.getDate())) age--;
            return `${age} ans`;
        },
        paymentLate() {
            const end = this.localUser.date_end_pay;
            return !end || new Date(end) < new Date(this.toInputDate(new Date()));
        },
        contactRows() {
            const u = this.user || {};
            return [
                { label: "Téléphone", value: u.tel_num || "—", tel: u.tel_num },
                { label: "Téléphone d'urgence", value: u.tel_emergency || "—", tel: u.tel_emergency },
                { label: "Téléphone médical", value: u.tel_medic || "—", tel: u.tel_medic },
                { label: "Poids", value: u.weight ? `${u.weight} kg` : "—" },
            ];
        },
        licensesForDisplay() {
            // attends un tableau d’objets { id, number_plain, federation: { code } }
            return Array.isArray(this.licenses) ? this.licenses : [];
        },
        // Aperçu du nom en cours d'édition, avec le grade/la formation actuels
        // (ces deux derniers ne sont pas dans localUser : voir les selects dédiés).
        headerUser() {
            return {
                ...this.user,
                firstname: this.localUser.firstname || this.user?.firstname,
                name: this.localUser.name || this.user?.name,
                grade: this.localUser.grade,
                formation: this.localUser.formation,
            };
        },
    },
    methods: {
        gradeLabel(g) {
            return gradeLabel(g);
        },
        formationLabel(f) {
            return formationLabel(f);
        },
        toInputDate(value) {
            if (!value) return "";
            const d = new Date(value);
            if (isNaN(d)) return "";
            const yyyy = d.getFullYear();
            const mm = String(d.getMonth() + 1).padStart(2, "0");
            const dd = String(d.getDate()).padStart(2, "0");
            return `${yyyy}-${mm}-${dd}`;
        },
        close() {
            this.$emit("close");
        },
        authHeaders() {
            return { Authorization: `Bearer ${localStorage.getItem("accessToken")}` };
        },
        async loadReliability(id) {
            this.reliability = null;
            this.reliabilityLoading = true;
            try {
                const res = await fetch(`${this.baseUrl}/discipline/users/${id}`, { headers: this.authHeaders() });
                if (res.ok) this.reliability = await res.json();
            } catch (error) {
                console.error(error);
            } finally {
                this.reliabilityLoading = false;
            }
        },
        async toggleAbsencePermission(enabled) {
            this.permissionSaving = true;
            this.permissionError = "";
            try {
                const res = await fetch(`${this.baseUrl}/discipline/users/${this.user.id}/absence-permission`, {
                    method: "PATCH",
                    headers: { ...this.authHeaders(), "Content-Type": "application/json" },
                    body: JSON.stringify({ enabled }),
                });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                this.$emit("user-patched", { id: this.user.id, can_mark_absence: enabled });
            } catch (error) {
                console.error(error);
                this.permissionError = "Impossible de modifier ce droit. Réessaie.";
            } finally {
                this.permissionSaving = false;
            }
        },
        async toggleTutorialPermission(enabled) {
            this.permissionSaving = true;
            this.permissionError = "";
            try {
                const res = await fetch(`${this.baseUrl}/tutorials/editors/${this.user.id}`, {
                    method: "PATCH",
                    headers: { ...this.authHeaders(), "Content-Type": "application/json" },
                    body: JSON.stringify({ enabled }),
                });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                this.$emit("user-patched", { id: this.user.id, can_edit_tutorials: enabled });
            } catch (error) {
                console.error(error);
                this.permissionError = "Impossible de modifier ce droit. Réessaie.";
            } finally {
                this.permissionSaving = false;
            }
        },
        async toggleDeletePermission(enabled) {
            this.permissionSaving = true;
            this.permissionError = "";
            try {
                const res = await fetch(`${this.baseUrl}/users/${this.user.id}/delete-permission`, {
                    method: "PATCH",
                    headers: { ...this.authHeaders(), "Content-Type": "application/json" },
                    body: JSON.stringify({ enabled }),
                });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                this.$emit("user-patched", { id: this.user.id, can_delete_accounts: enabled });
            } catch (error) {
                console.error(error);
                this.permissionError = "Impossible de modifier ce droit. Réessaie.";
            } finally {
                this.permissionSaving = false;
            }
        },
        onAvatarSaved(blob) {
            this.avatarBlob = blob;
        },
        emitUpdate() {
            this.$emit("update-user", {
                firstname: this.localUser.firstname || null,
                name: this.localUser.name || null,
                birthday: this.localUser.birthday || null,
                // N'envoie le sexe que s'il est connu (le back refuse autre chose qu'un booléen).
                ...(typeof this.localUser.gender === "boolean" ? { gender: this.localUser.gender } : {}),
                date_payment: this.localUser.date_payment || null,
                date_end_pay: this.localUser.date_end_pay || null,
                avatar: this.avatarBlob, // Blob | null — géré côté parent (multipart si présent)
                grade: this.localUser.grade,
                formation: this.localUser.formation,
            });
        },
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
        async confirmDelete() {
            const label = [this.user?.firstname, this.user?.name].filter(Boolean).join(" ") || this.user?.email;
            const ok = await useDialog().confirm(`Supprimer définitivement le compte de ${label} ? Cette action est irréversible.`,
                { title: "Supprimer le compte", danger: true, confirmLabel: "Supprimer" });
            if (ok) {
                this.$emit("delete-user", this.user);
            }
        },
        toggleUserRole(userId) {
            const newRole = this.user?.role === 0 ? 1 : 0;
            this.$emit("change-role", userId, newRole);
        },
        // JJ/MM/AAAA (N ans)
        formatBirthday(birthday) {
            return formatBirthday(birthday, "Non Renseigné");
        },
        formatDate(dateStr) {
            return formatDate(dateStr, "—");
        },
    },
};
</script>

<style scoped>
@reference "../assets/main.css";

.section-title {
    @apply flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-text-muted;
}
</style>
