<template>
  <nav
    v-if="session.authenticated"
    class="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 backdrop-blur"
    style="padding-bottom: env(safe-area-inset-bottom)"
    aria-label="Navigation principale"
  >
    <ul class="mx-auto flex h-16 max-w-xl items-stretch justify-around">
      <li v-for="item in items" :key="item.label" class="flex-1">
        <component
          :is="item.to ? NuxtLinkComp : 'button'"
          v-bind="item.to ? { to: item.to } : { type: 'button' }"
          class="flex h-full w-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors"
          :class="isActive(item) ? 'text-accent' : 'text-text-muted hover:text-text'"
          :aria-current="isActive(item) ? 'page' : undefined"
          @click="item.action?.()"
        >
          <span class="relative">
            <Icon :name="isActive(item) ? item.iconActive : item.icon" class="text-2xl" aria-hidden="true" />
            <span v-if="item.dot" class="absolute -right-1 -top-0.5 h-2.5 w-2.5 rounded-full bg-red-600 ring-2 ring-surface"></span>
          </span>
          <span>{{ item.label }}</span>
        </component>
      </li>
    </ul>
  </nav>

  <!-- Panneau « Plus » : liens secondaires -->
  <Teleport to="body">
    <transition name="sheet-fade">
      <div v-if="moreOpen" class="fixed inset-0 z-50 bg-black/50" @click="moreOpen = false"></div>
    </transition>
    <transition name="sheet">
      <div
        v-if="moreOpen"
        class="fixed inset-x-0 bottom-0 z-50 mx-auto max-w-xl rounded-t-2xl border-t border-border bg-surface px-2 pt-2 text-text shadow-2xl"
        style="padding-bottom: calc(env(safe-area-inset-bottom) + 0.5rem)"
        role="dialog"
        aria-modal="true"
        aria-label="Plus d'options"
      >
        <div class="mx-auto mb-2 h-1.5 w-10 rounded-full bg-border" aria-hidden="true"></div>
        <ul>
          <li v-for="link in moreLinks" :key="link.to">
            <NuxtLink :to="link.to" class="flex min-h-12 items-center gap-3 rounded-lg px-3 hover:bg-surface-2"
              @click="moreOpen = false">
              <Icon :name="link.icon" class="text-xl text-text-muted" aria-hidden="true" />
              <span class="font-medium">{{ link.label }}</span>
            </NuxtLink>
          </li>
          <li class="mt-1 border-t border-border pt-1">
            <button type="button" class="flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-red-600 hover:bg-surface-2"
              @click="logout">
              <Icon name="ph:sign-out-bold" class="text-xl" aria-hidden="true" />
              <span class="font-medium">Déconnexion</span>
            </button>
          </li>
        </ul>
      </div>
    </transition>
  </Teleport>
</template>

<script setup>
import { resolveComponent } from "vue";
import { readSession, logout } from "~/composables/useSession";
import { useDiscipline } from "~/composables/useDiscipline";

const NuxtLinkComp = resolveComponent("NuxtLink");
const route = useRoute();
const session = readSession();
const { report } = useDiscipline();
const moreOpen = ref(false);

const isAdmin = session.role === 1 || session.role === 2;

const items = computed(() => [
  { label: "Cours", to: "/", icon: "ph:barbell", iconActive: "ph:barbell-fill", match: p => p === "/" },
  { label: "Calendrier", to: "/calendar", icon: "ph:calendar-blank", iconActive: "ph:calendar-blank-fill" },
  {
    label: "Profil", to: "/profil", icon: "ph:user-circle", iconActive: "ph:user-circle-fill",
    dot: !!report.value && (report.value.isPenalized || report.value.isBlocked),
  },
  ...(isAdmin ? [{ label: "Admin", to: "/admin", icon: "ph:shield-check", iconActive: "ph:shield-check-fill" }] : []),
  {
    label: "Plus", icon: "ph:dots-three-circle", iconActive: "ph:dots-three-circle-fill",
    action: () => { moreOpen.value = true; },
    match: () => moreOpen.value || moreLinks.value.some(l => route.path === l.to),
  },
]);

const moreLinks = computed(() => [
  ...(report.value?.canMarkAbsence ? [{ to: "/absences", label: "Signaler des absences", icon: "ph:user-minus" }] : []),
  { to: "/reglement", label: "Règlement", icon: "ph:scroll" },
  { to: "/assurance", label: "Déclarations d'assurance", icon: "ph:first-aid-kit" },
  { to: "/tutoriel", label: "Tutoriel", icon: "ph:question" },
  { to: "/versions", label: "Nouveautés de l'app", icon: "ph:sparkle" },
]);

function isActive(item) {
  if (item.match) return item.match(route.path);
  return route.path === item.to || route.path.startsWith(`${item.to}/`);
}

watch(() => route.fullPath, () => { moreOpen.value = false; });

// Réserve la place de la barre pour les éléments flottants (voir main.css).
onMounted(() => {
  if (session.authenticated) document.documentElement.classList.add("has-bottom-nav");
});
onBeforeUnmount(() => document.documentElement.classList.remove("has-bottom-nav"));
</script>

<style scoped>
.sheet-enter-active, .sheet-leave-active { transition: transform 0.22s ease; }
.sheet-enter-from, .sheet-leave-to { transform: translateY(100%); }
.sheet-fade-enter-active, .sheet-fade-leave-active { transition: opacity 0.2s ease; }
.sheet-fade-enter-from, .sheet-fade-leave-to { opacity: 0; }
@media (prefers-reduced-motion: reduce) {
  .sheet-enter-active, .sheet-leave-active, .sheet-fade-enter-active, .sheet-fade-leave-active { transition: none; }
}
</style>
