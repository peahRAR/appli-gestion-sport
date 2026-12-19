<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from "vue"

const config = useRuntimeConfig()
const API_URL = config.public.siteUrl

const token = ref("")
const events = ref([])
const loading = ref(false)
const errorMsg = ref("")

const TYPE_OPTIONS = ["Réunion", "Compétition", "Invitation club externe", "Vie associatif"]
const FOR_WHO_OPTIONS = ["Tout le monde", "Cadres et Bureau", "Adultes", "Ados"]

const DESCRIPTION_MAX = 85

const form = ref({
    title: "",
    type: TYPE_OPTIONS[0],
    forWho: FOR_WHO_OPTIONS[0],
    startDate: "",
    startTime: "",
    endDate: "",
    endTime: "",
    location: "",
    description: "",
})

const descriptionCount = computed(() => (form.value.description || "").length)

// -----------------------------
// Filtres (type + pour qui)
// -----------------------------
const filters = ref({
    types: [...TYPE_OPTIONS],     // par défaut: tout affiché
    forWho: [...FOR_WHO_OPTIONS], // par défaut: tout affiché
})

function toggleFilter(kind, value) {
    const arr = filters.value[kind]
    const i = arr.indexOf(value)
    if (i >= 0) arr.splice(i, 1)
    else arr.push(value)
}

// Nombre de critères désactivés (0 = tout est affiché).
const activeFilterCount = computed(() =>
    (TYPE_OPTIONS.length - filters.value.types.length) + (FOR_WHO_OPTIONS.length - filters.value.forWho.length))

// Création et filtres repliés : le calendrier est la première chose visible.
const showCreate = ref(false)
const showFilters = ref(false)

function resetFilters() {
    filters.value.types = [...TYPE_OPTIONS]
    filters.value.forWho = [...FOR_WHO_OPTIONS]
}

const safeEvents = computed(() => {
    if (!Array.isArray(events.value)) return []
    return events.value.filter((e) => e && typeof e === "object" && (e.title || e.startDate))
})

const filteredEvents = computed(() => {
    const list = safeEvents.value

    // si l’utilisateur décoche tout, on affiche rien (comportement attendu)
    const typeSet = new Set(filters.value.types)
    const whoSet = new Set(filters.value.forWho)

    return list.filter((e) => {
        const okType = !e.type || typeSet.has(e.type)
        const okWho = !e.forWho || whoSet.has(e.forWho)
        return okType && okWho
    })
})

// --- JWT decode (UI only) ---
function base64UrlDecode(str) {
    const pad = "=".repeat((4 - (str.length % 4)) % 4)
    const b64 = (str + pad).replace(/-/g, "+").replace(/_/g, "/")
    try {
        return decodeURIComponent(
            atob(b64)
                .split("")
                .map((c) => "%" + c.charCodeAt(0).toString(16).padStart(2, "0"))
                .join("")
        )
    } catch {
        return null
    }
}
function getJwtPayload(jwt) {
    if (!jwt || typeof jwt !== "string") return null
    const parts = jwt.split(".")
    if (parts.length !== 3) return null
    const decoded = base64UrlDecode(parts[1])
    if (!decoded) return null
    try {
        return JSON.parse(decoded)
    } catch {
        return null
    }
}

const jwtPayload = computed(() => getJwtPayload(token.value))
const userRole = computed(() => jwtPayload.value?.role)
const canManage = computed(() => userRole.value === 1 || userRole.value === 2)

// -----------------------------
// Photon autocomplete (front only)
// -----------------------------
const PHOTON_ENDPOINT = "https://photon.komoot.io/api/"
const locationQuery = ref("")
const locationSuggestions = ref([])
const locationOpen = ref(false)
const locationLoading = ref(false)
const locationError = ref("")
const activeIndex = ref(-1)
let debounceTimer = null
let abortCtrl = null
let suppressWatchOnce = false

function normalizePhotonFeature(f) {
    const p = f?.properties || {}
    const parts = [
        p.name,
        p.housenumber && p.street ? `${p.housenumber} ${p.street}` : p.street,
        p.postcode,
        p.city || p.town || p.village,
        p.state,
        p.country,
    ].filter(Boolean)

    const label = parts.join(", ")
    const coords = Array.isArray(f?.geometry?.coordinates) ? f.geometry.coordinates : null
    const lon = coords?.[0]
    const lat = coords?.[1]
    return { label, lat, lon, raw: f }
}

async function photonSearch(q) {
    if (!q || q.trim().length < 3) {
        locationSuggestions.value = []
        locationOpen.value = false
        locationError.value = ""
        activeIndex.value = -1
        return
    }

    if (debounceTimer) clearTimeout(debounceTimer)

    debounceTimer = setTimeout(async () => {
        if (abortCtrl) abortCtrl.abort()
        abortCtrl = new AbortController()

        locationLoading.value = true
        locationError.value = ""

        try {
            const url = new URL(PHOTON_ENDPOINT)
            url.searchParams.set("q", q.trim())
            url.searchParams.set("limit", "6")
            url.searchParams.set("lang", "fr")

            const res = await fetch(url.toString(), { signal: abortCtrl.signal })
            if (!res.ok) {
                locationSuggestions.value = []
                locationOpen.value = false
                locationError.value = `Erreur autocomplete: ${res.status}`
                return
            }

            const data = await res.json().catch(() => null)
            const feats = Array.isArray(data?.features) ? data.features : []
            const mapped = feats.map(normalizePhotonFeature).filter((x) => x.label)

            locationSuggestions.value = mapped
            locationOpen.value = mapped.length > 0
            activeIndex.value = mapped.length ? 0 : -1
        } catch (e) {
            if (e?.name === "AbortError") return
            locationSuggestions.value = []
            locationOpen.value = false
            locationError.value = "Erreur autocomplete"
        } finally {
            locationLoading.value = false
        }
    }, 350)
}

function selectLocation(s) {
    suppressWatchOnce = true
    locationQuery.value = s.label
    form.value.location = s.label
    locationOpen.value = false
    locationSuggestions.value = []
    activeIndex.value = -1
}

function onLocationFocus() {
    if (locationSuggestions.value.length) locationOpen.value = true
}
function onLocationBlur() {
    setTimeout(() => {
        locationOpen.value = false
    }, 120)
}
function onLocationKeydown(e) {
    if (!locationOpen.value && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
        if (locationSuggestions.value.length) locationOpen.value = true
        return
    }
    if (!locationOpen.value) return

    if (e.key === "ArrowDown") {
        e.preventDefault()
        if (!locationSuggestions.value.length) return
        activeIndex.value = (activeIndex.value + 1) % locationSuggestions.value.length
    } else if (e.key === "ArrowUp") {
        e.preventDefault()
        if (!locationSuggestions.value.length) return
        activeIndex.value = (activeIndex.value - 1 + locationSuggestions.value.length) % locationSuggestions.value.length
    } else if (e.key === "Enter") {
        if (activeIndex.value >= 0 && locationSuggestions.value[activeIndex.value]) {
            e.preventDefault()
            selectLocation(locationSuggestions.value[activeIndex.value])
        }
    } else if (e.key === "Escape") {
        locationOpen.value = false
    }
}

watch(
    () => form.value.location,
    (v) => {
        if (locationQuery.value !== (v || "")) locationQuery.value = v || ""
    },
    { immediate: true }
)

watch(locationQuery, (q) => {
    form.value.location = q
    if (suppressWatchOnce) {
        suppressWatchOnce = false
        return
    }
    photonSearch(q)
})

// hard-limit description at 85 even if user pastes more
watch(
    () => form.value.description,
    (v) => {
        if (!v) return
        if (v.length > DESCRIPTION_MAX) form.value.description = v.slice(0, DESCRIPTION_MAX)
    }
)

// -----------------------------
// API calls
// -----------------------------
async function fetchEvents() {
    loading.value = true
    errorMsg.value = ""
    try {
        const res = await fetch(`${API_URL}/club-calendar`, {
            headers: { "Content-Type": "application/json" },
        })

        if (!res.ok) {
            errorMsg.value = `Erreur API: ${res.status}`
            events.value = []
            return
        }

        const data = await res.json().catch(() => null)
        if (!Array.isArray(data)) {
            errorMsg.value = "Réponse API inattendue"
            events.value = []
            return
        }

        events.value = data.filter((e) => e && typeof e === "object")
    } catch {
        errorMsg.value = "Erreur réseau"
        events.value = []
    } finally {
        loading.value = false
    }
}

async function createEvent() {
    const payload = {
        title: form.value.title?.trim(),
        type: form.value.type,
        forWho: form.value.forWho,
        startDate: form.value.startDate,
        startTime: form.value.startTime || undefined,
        endDate: form.value.endDate || undefined,
        endTime: form.value.endTime || undefined,
        location: form.value.location?.trim(),
        description: form.value.description?.trim() || undefined,
    }
    Object.keys(payload).forEach((k) => payload[k] === undefined && delete payload[k])

    const res = await fetch(`${API_URL}/club-calendar`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token.value}`,
        },
        body: JSON.stringify(payload),
    })

    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
        showApiError(data, "L'événement n'a pas pu être créé.")
        return
    }

    form.value = {
        title: "",
        type: TYPE_OPTIONS[0],
        forWho: FOR_WHO_OPTIONS[0],
        startDate: "",
        startTime: "",
        endDate: "",
        endTime: "",
        location: "",
        description: "",
    }

    locationQuery.value = ""
    locationSuggestions.value = []
    locationOpen.value = false
    activeIndex.value = -1
    locationError.value = ""

    showCreate.value = false
    useToast().show("Événement ajouté au calendrier.")
    await fetchEvents()
}

// Message d'erreur du serveur dans une fenêtre de l'app (plus de JSON brut).
function showApiError(data, fallback) {
    const msg = Array.isArray(data?.message) ? data.message.join("\n") : data?.message
    useDialog().alert(msg || fallback, { tone: "error" })
}

async function deleteEvent(id) {
    if (!id) return

    const res = await fetch(`${API_URL}/club-calendar/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token.value}` },
    })

    if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        showApiError(data, "L'événement n'a pas pu être supprimé.")
        return
    }

    await fetchEvents()
}

// -----------------------------
// Vue Liste / Calendrier (préférence mémorisée)
// -----------------------------
// Nouvelle clé : tout le monde repart sur le calendrier (l'ancienne valeur par
// défaut était la liste), puis le choix de chacun est mémorisé.
const VIEW_MODE_STORAGE_KEY = "calendarViewMode.v2"
const viewMode = ref("calendar") // "calendar" | "list" — calendrier par défaut

function setViewMode(mode) {
    viewMode.value = mode
    try {
        localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode)
    } catch { }
}

onMounted(async () => {
    token.value = localStorage.getItem("accessToken") || ""
    try {
        const stored = localStorage.getItem(VIEW_MODE_STORAGE_KEY)
        if (stored === "list" || stored === "calendar") viewMode.value = stored
    } catch { }
    await fetchEvents()
    window.addEventListener("app:refresh", fetchEvents)
})

onUnmounted(() => {
    window.removeEventListener("app:refresh", fetchEvents)
})
</script>

<template>
    <div class="mx-auto max-w-5xl space-y-4 overflow-x-hidden p-3 md:p-6">
        <!-- En-tête : titre + choix de la vue -->
        <div class="flex flex-wrap items-center justify-between gap-3">
            <h1 class="text-2xl font-bold">Calendrier</h1>
            <div class="flex items-center gap-2">
                <StandaloneRefreshButton @refresh="fetchEvents" />
                <div class="flex gap-1 rounded-full border border-border bg-surface p-1" role="radiogroup" aria-label="Vue">
                    <button type="button" role="radio" :aria-checked="viewMode === 'calendar'"
                        class="inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold"
                        :class="viewMode === 'calendar' ? 'bg-accent text-accent-fg' : 'text-text-muted'"
                        @click="setViewMode('calendar')">
                        <Icon name="ph:calendar-blank" aria-hidden="true" /> Calendrier
                    </button>
                    <button type="button" role="radio" :aria-checked="viewMode === 'list'"
                        class="inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold"
                        :class="viewMode === 'list' ? 'bg-accent text-accent-fg' : 'text-text-muted'"
                        @click="setViewMode('list')">
                        <Icon name="ph:list-bullets" aria-hidden="true" /> Liste
                    </button>
                </div>
            </div>
        </div>

        <!-- Actions discrètes : filtres (repliés) et création (admins) -->
        <div class="flex flex-wrap items-center gap-2">
            <button type="button" class="ui-btn ui-btn-secondary min-h-9 px-3" :aria-expanded="showFilters"
                @click="showFilters = !showFilters">
                <Icon name="ph:funnel" aria-hidden="true" />
                Filtres
                <span v-if="activeFilterCount" class="rounded-full bg-accent px-1.5 text-xs text-accent-fg">{{ activeFilterCount }}</span>
                <Icon name="ph:caret-down" class="transition-transform" :class="showFilters ? 'rotate-180' : ''" aria-hidden="true" />
            </button>
            <span class="text-sm text-text-muted">
                {{ filteredEvents.length }} événement{{ filteredEvents.length > 1 ? "s" : "" }}<template
                    v-if="filteredEvents.length !== safeEvents.length"> sur {{ safeEvents.length }}</template>
            </span>
            <button v-if="canManage" type="button" class="ui-btn ui-btn-primary ml-auto min-h-9 px-3" aria-label="Ajouter un événement" @click="showCreate = true">
                <Icon name="ph:plus-bold" aria-hidden="true" /> Ajouter
            </button>
        </div>

        <section v-show="showFilters" class="ui-card space-y-4">
            <div class="space-y-2">
                <div class="text-sm font-semibold">Type</div>
                <div class="flex flex-wrap gap-2">
                    <button v-for="t in TYPE_OPTIONS" :key="t" type="button" :aria-pressed="filters.types.includes(t)"
                        class="min-h-9 rounded-full border px-3 text-sm font-semibold" @click="toggleFilter('types', t)"
                        :class="filters.types.includes(t) ? 'border-accent bg-accent text-accent-fg' : 'border-border bg-surface text-text-muted'">
                        {{ t }}
                    </button>
                </div>
            </div>
            <div class="space-y-2">
                <div class="text-sm font-semibold">Pour qui</div>
                <div class="flex flex-wrap gap-2">
                    <button v-for="w in FOR_WHO_OPTIONS" :key="w" type="button" :aria-pressed="filters.forWho.includes(w)"
                        class="min-h-9 rounded-full border px-3 text-sm font-semibold" @click="toggleFilter('forWho', w)"
                        :class="filters.forWho.includes(w) ? 'border-accent bg-accent text-accent-fg' : 'border-border bg-surface text-text-muted'">
                        {{ w }}
                    </button>
                </div>
            </div>
            <button v-if="activeFilterCount" type="button" class="text-sm font-semibold text-accent underline-offset-2 hover:underline"
                @click="resetFilters">
                Tout afficher
            </button>
        </section>

        <div v-if="errorMsg" class="rounded-lg bg-red-600/10 p-3 text-sm text-red-700 dark:text-red-300">
            {{ errorMsg }}
        </div>

        <!-- CALENDRIER / LISTE -->
        <div v-if="loading" class="py-6 text-center text-text-muted">Chargement…</div>
        <MonthCalendar v-else-if="viewMode === 'calendar'" :events="filteredEvents" :can-manage="canManage" @delete="deleteEvent" />
        <template v-else>
            <p v-if="filteredEvents.length === 0" class="py-6 text-center text-sm text-text-muted">Aucun événement à afficher.</p>
            <div v-else class="grid grid-cols-1 gap-4 md:grid-cols-3 xl:grid-cols-4">
                <CardCalendar v-for="event in filteredEvents" :key="event.id" :event="event" :can-manage="canManage"
                    @delete="deleteEvent" />
            </div>
        </template>

        <!-- CRÉATION (admins) : dans une fenêtre, pour ne pas encombrer la page -->
        <TheModal v-if="canManage" :isOpen="showCreate" title="Nouvel événement" @close="showCreate = false">
            <form class="flex flex-col gap-4" @submit.prevent="createEvent">
                <div>
                    <label for="ce-title" class="ui-label">Titre <span class="text-red-500">*</span></label>
                    <input id="ce-title" v-model="form.title" required class="ui-input" />
                </div>
                <div class="grid grid-cols-2 gap-3">
                    <div class="min-w-0">
                        <label for="ce-type" class="ui-label">Type <span class="text-red-500">*</span></label>
                        <select id="ce-type" v-model="form.type" class="ui-input">
                            <option v-for="opt in TYPE_OPTIONS" :key="opt" :value="opt">{{ opt }}</option>
                        </select>
                    </div>
                    <div class="min-w-0">
                        <label for="ce-who" class="ui-label">Pour qui <span class="text-red-500">*</span></label>
                        <select id="ce-who" v-model="form.forWho" class="ui-input">
                            <option v-for="opt in FOR_WHO_OPTIONS" :key="opt" :value="opt">{{ opt }}</option>
                        </select>
                    </div>
                </div>

                <div class="relative">
                    <label for="ce-location" class="ui-label">Lieu <span class="text-red-500">*</span></label>
                    <input id="ce-location" v-model="locationQuery" class="ui-input" autocomplete="off"
                        @focus="onLocationFocus" @blur="onLocationBlur" @keydown="onLocationKeydown" />
                    <span v-if="locationLoading" class="absolute right-3 top-10 text-xs text-text-muted">…</span>
                    <p v-if="locationError" class="mt-1 text-xs text-text-muted">{{ locationError }}</p>
                    <div v-if="locationOpen && locationSuggestions.length"
                        class="absolute z-50 mt-2 w-full overflow-hidden rounded-lg border border-border bg-surface shadow-lg">
                        <button v-for="(s, i) in locationSuggestions" :key="s.label + i" type="button"
                            class="w-full px-3 py-2 text-left text-sm hover:bg-bg"
                            :class="i === activeIndex ? 'bg-bg' : ''" @mousedown.prevent="selectLocation(s)">
                            <div class="truncate">{{ s.label }}</div>
                        </button>
                    </div>
                </div>

                <div class="grid grid-cols-2 gap-3">
                    <div class="min-w-0">
                        <label for="ce-start-date" class="ui-label">Début <span class="text-red-500">*</span></label>
                        <input id="ce-start-date" v-model="form.startDate" type="date" required class="ui-input" />
                    </div>
                    <div class="min-w-0">
                        <label for="ce-start-time" class="ui-label">Heure <span class="font-normal text-text-muted">(option.)</span></label>
                        <input id="ce-start-time" v-model="form.startTime" type="time" class="ui-input" />
                    </div>
                    <div class="min-w-0">
                        <label for="ce-end-date" class="ui-label">Fin <span class="font-normal text-text-muted">(option.)</span></label>
                        <input id="ce-end-date" v-model="form.endDate" type="date" class="ui-input" />
                    </div>
                    <div class="min-w-0">
                        <label for="ce-end-time" class="ui-label">Heure <span class="font-normal text-text-muted">(option.)</span></label>
                        <input id="ce-end-time" v-model="form.endTime" type="time" class="ui-input" />
                    </div>
                </div>

                <div>
                    <div class="flex items-end justify-between gap-3">
                        <label for="ce-desc" class="ui-label">Description <span class="font-normal text-text-muted">(facultatif)</span></label>
                        <span class="mb-1 text-xs text-text-muted">{{ descriptionCount }}/{{ DESCRIPTION_MAX }}</span>
                    </div>
                    <textarea id="ce-desc" v-model="form.description" rows="2" class="ui-input resize-none"
                        :maxlength="DESCRIPTION_MAX" />
                </div>

                <div class="flex gap-2">
                    <button type="button" class="ui-btn ui-btn-secondary flex-1" @click="showCreate = false">Annuler</button>
                    <button type="submit" class="ui-btn ui-btn-primary flex-1">Créer</button>
                </div>
            </form>
        </TheModal>
    </div>
</template>

<style scoped>
input[type="date"],
input[type="time"] {
    max-width: 100%;
    min-width: 0;
    width: 100%;
    box-sizing: border-box;
    -webkit-appearance: none;
    appearance: none;
    display: block;
    line-height: normal;
}
</style>
