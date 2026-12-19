<template>
    <article class="mx-2 flex flex-col rounded-2xl border bg-surface p-4 shadow-sm"
        :class="isParticipating ? 'border-green-600/60' : isWaitlisted ? 'border-amber-500/60' : 'border-border'">
        <!-- En-tête : date, intitulé, statut -->
        <div class="flex items-start gap-3">
            <div class="flex w-14 shrink-0 flex-col items-center rounded-xl bg-surface-2 py-1.5 leading-tight"
                aria-hidden="true">
                <span class="text-[11px] font-semibold uppercase text-text-muted">{{ weekday }}</span>
                <span class="text-2xl font-bold text-text">{{ dayNumber }}</span>
                <span class="text-[11px] uppercase text-text-muted">{{ month }}</span>
            </div>

            <div class="min-w-0 flex-1">
                <div class="flex items-start justify-between gap-2">
                    <h3 class="truncate text-lg font-bold uppercase text-text">{{ event.name_event }}</h3>
                    <span v-if="status" class="shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold"
                        :class="status.classes">{{ status.label }}</span>
                </div>
                <p class="mt-0.5 flex items-center gap-1 text-sm text-text">
                    <Icon name="ph:clock" class="shrink-0 text-base text-text-muted" aria-hidden="true" />
                    <span class="sr-only">{{ event.formattedDate }},</span>
                    {{ event.formattedTime }} – {{ event.formattedEndTime }}
                    <span class="text-text-muted">({{ event.formattedDuration }})</span>
                </p>
                <p class="flex items-center gap-1 text-sm text-text-muted">
                    <Icon name="material-symbols:sports-mma" class="shrink-0 text-base" aria-hidden="true" />
                    {{ event.coach }}
                </p>
            </div>
        </div>

        <!-- Description -->
        <div v-if="event.overview" class="mt-3">
            <p class="whitespace-pre-line text-sm text-text-muted" :class="{ 'line-clamp-3': !event.showOverflow }">
                {{ event.overview }}
            </p>
            <button v-if="event.overview.length > 150" type="button"
                class="mt-1 min-h-11 text-sm font-semibold text-text underline-offset-2 hover:underline"
                @click="$emit('toggle-overflow', event.id)">
                {{ event.showOverflow ? "Voir moins ▲" : "Voir plus ▼" }}
            </button>
        </div>

        <!-- Jauge de places (cliquable : liste des participants) -->
        <button type="button" class="mt-3 w-full text-left disabled:cursor-default" :disabled="participants === 0"
            :aria-label="`${participants} inscrits sur ${event.totalPlaces}. Voir la liste des participants`"
            @click="$emit('open-modal', event)">
            <div class="h-2 w-full overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
                <div class="h-full rounded-full transition-all" :class="gaugeColor" :style="{ width: `${fillPercent}%` }"></div>
            </div>
            <div class="mt-1 flex items-center justify-between text-sm">
                <span class="flex items-center gap-1 font-medium text-text" :class="{ underline: participants > 0 }">
                    <Icon name="ph:users-three" class="text-base" aria-hidden="true" />
                    {{ participants }}/{{ event.totalPlaces }} inscrit{{ participants > 1 ? "s" : "" }}
                </span>
                <span :class="event.places === 0 ? 'font-semibold text-red-600' : 'text-text-muted'">
                    {{ event.places === 0 ? "Complet" : `${event.places} place${event.places > 1 ? "s" : ""}` }}
                </span>
            </div>
        </button>

        <!-- Information contextuelle -->
        <p v-if="event.registrationLocked" class="sr-only">
            Inscriptions et désinscriptions fermées : le cours commence dans moins de 90 minutes.
        </p>
        <p v-else-if="isWaitlisted" class="mt-3 rounded-lg bg-amber-500/10 px-3 py-2 text-center text-sm text-amber-900 dark:text-amber-200">
            Tu es n°{{ event.waitlistPosition }} en liste d'attente : tu seras inscrit automatiquement si une place se libère.
        </p>
        <p v-else-if="isParticipating" class="mt-3 text-center text-xs"
            :class="inLateCancelZone ? 'font-semibold text-red-600' : 'text-text-muted'">
            <template v-if="inLateCancelZone">⚠️ Se désinscrire maintenant te donne un avertissement.</template>
            <template v-else>Désinscription sans avertissement jusqu'à {{ lateCancelDeadline }}.</template>
        </p>

        <!-- Action principale -->
        <button type="button" class="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-base font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60"
            :class="action.classes" :disabled="action.disabled || event.busy" @click="onAction">
            <Icon v-if="event.busy" name="svg-spinners:180-ring" class="text-lg" aria-hidden="true" />
            <Icon v-else-if="action.icon" :name="action.icon" class="text-lg" aria-hidden="true" />
            {{ action.label }}
        </button>
    </article>
</template>

<script>
const LATE_CANCEL_HOURS = 6;

export default {
    props: {
        event: { type: Object, required: true },
    },
    emits: ["open-modal", "participate", "toggle-overflow"],
    computed: {
        start() {
            return new Date(this.event.date_event);
        },
        weekday() {
            return this.start.toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "");
        },
        dayNumber() {
            return this.start.getDate();
        },
        month() {
            return this.start.toLocaleDateString("fr-FR", { month: "short" }).replace(".", "");
        },
        isParticipating() {
            return this.event.isParticipating === true;
        },
        isWaitlisted() {
            return this.event.waitlistPosition != null;
        },
        participants() {
            return this.event.totalPlaces - this.event.places;
        },
        fillPercent() {
            if (!this.event.totalPlaces) return 0;
            return Math.min(100, Math.round((this.participants / this.event.totalPlaces) * 100));
        },
        gaugeColor() {
            if (this.event.places === 0) return "bg-red-500";
            if (this.event.places <= this.event.totalPlaces * 0.2) return "bg-orange-500";
            return "bg-green-600";
        },
        status() {
            if (this.isParticipating) return { label: "Inscrit ✓", classes: "bg-green-600 text-white" };
            if (this.isWaitlisted) return { label: `Attente n°${this.event.waitlistPosition}`, classes: "bg-amber-500 text-black" };
            return null;
        },
        lateCancelLimit() {
            return isNaN(this.start) ? null : new Date(this.start.getTime() - LATE_CANCEL_HOURS * 3600 * 1000);
        },
        inLateCancelZone() {
            return !!this.lateCancelLimit && Date.now() >= this.lateCancelLimit.getTime();
        },
        lateCancelDeadline() {
            if (!this.lateCancelLimit) return "";
            return this.lateCancelLimit.toLocaleString("fr-FR", { weekday: "long", hour: "2-digit", minute: "2-digit" });
        },
        action() {
            if (this.event.registrationLocked) {
                return { label: "Fermé (moins de 90 min avant)", icon: "ph:lock-simple", disabled: true, classes: "bg-surface-2 text-text-muted" };
            }
            if (this.isParticipating) {
                return { label: "Me désinscrire", icon: "ph:x-circle", classes: "border border-red-600/60 bg-transparent text-red-600 hover:bg-red-600/10" };
            }
            if (this.isWaitlisted) {
                return { label: "Quitter la liste d'attente", icon: "ph:sign-out", classes: "border border-border bg-surface-2 text-text hover:bg-surface" };
            }
            if (this.event.places === 0) {
                return { label: "Rejoindre la liste d'attente", icon: "ph:hourglass-medium", classes: "bg-amber-500 text-black hover:bg-amber-400" };
            }
            return { label: "M'inscrire", icon: "ph:check-circle", classes: "bg-accent text-accent-fg hover:opacity-90" };
        },
    },
    methods: {
        async onAction() {
            if (this.isParticipating) {
                this.$emit("participate", this.event, false);
                return;
            }
            if (this.isWaitlisted) {
                const confirmed = await useDialog().confirm(
                    "Si tu quittes la liste d'attente, tu perds ta place. Si tu te réinscris ensuite, tu passeras en dernière position.",
                    { title: "Quitter la liste d'attente ?", confirmLabel: "Quitter la liste", cancelLabel: "Rester", danger: true }
                );
                if (confirmed) this.$emit("participate", this.event, false);
                return;
            }
            this.$emit("participate", this.event, true);
        },
    },
};
</script>
