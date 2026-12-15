<template>
  <!-- Sous l'en-tête, au-dessus de la barre du bas : jamais sous le pouce. -->
  <div class="pointer-events-none fixed inset-x-0 z-[60] flex flex-col items-center gap-2 px-3"
    style="bottom: calc(var(--bottom-nav-h) + 1rem)" aria-live="polite" role="status">
    <TransitionGroup name="toast">
      <button v-for="t in toasts" :key="t.id" type="button"
        class="pointer-events-auto flex min-h-11 w-full max-w-sm items-center gap-2 rounded-xl px-4 py-2 text-left text-sm font-semibold shadow-lg"
        :class="tones[t.tone]" @click="dismiss(t.id)">
        <Icon :name="icons[t.tone]" class="shrink-0 text-lg" aria-hidden="true" />
        <span>{{ t.message }}</span>
      </button>
    </TransitionGroup>
  </div>
</template>

<script setup>
import { useToast } from "~/composables/useToast";

const { toasts, dismiss } = useToast();
const tones = {
  success: "bg-green-700 text-white",
  info: "bg-surface text-text border border-border",
  error: "bg-red-700 text-white",
};
const icons = { success: "ph:check-circle-fill", info: "ph:info-fill", error: "ph:warning-circle-fill" };
</script>

<style scoped>
.toast-enter-active, .toast-leave-active { transition: all 0.2s ease; }
.toast-enter-from, .toast-leave-to { opacity: 0; transform: translateY(0.5rem); }
@media (prefers-reduced-motion: reduce) {
  .toast-enter-active, .toast-leave-active { transition: none; }
}
</style>
