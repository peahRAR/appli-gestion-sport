<!-- Carte de section de l'administration : icône, titre, compteur, et contenu
     éventuellement repliable (formulaires longs fermés par défaut sur mobile). -->
<template>
  <section class="ui-card" :class="tone === 'danger' ? 'border-red-600/40' : ''">
    <component :is="collapsible ? 'button' : 'div'" :type="collapsible ? 'button' : undefined"
      class="flex w-full items-center gap-3 text-left" :class="collapsible ? 'min-h-11' : ''"
      :aria-expanded="collapsible ? open : undefined" @click="collapsible && (open = !open)">
      <span v-if="icon" class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
        :class="tone === 'danger' ? 'bg-red-600/10 text-red-600 dark:text-red-400' : 'bg-accent/10 text-accent'">
        <Icon :name="icon" class="h-5 w-5" aria-hidden="true" />
      </span>
      <span class="min-w-0 flex-1">
        <span class="flex items-center gap-2">
          <!-- Un titre ne peut pas être dans un bouton : simple texte quand la section est repliable. -->
          <component :is="collapsible ? 'span' : 'h2'" class="truncate text-lg font-bold"
            :class="tone === 'danger' ? 'text-red-600 dark:text-red-400' : ''">{{ title }}</component>
          <span v-if="count !== null && count !== undefined"
            class="ui-chip shrink-0 bg-bg text-text-muted">{{ count }}</span>
        </span>
        <span v-if="subtitle" class="block text-sm text-text-muted">{{ subtitle }}</span>
      </span>
      <slot name="actions" />
      <Icon v-if="collapsible" name="ph:caret-down" class="h-5 w-5 shrink-0 text-text-muted transition-transform"
        :class="open ? 'rotate-180' : ''" aria-hidden="true" />
    </component>
    <div v-show="!collapsible || open" class="mt-4">
      <slot />
    </div>
  </section>
</template>

<script setup>
const props = defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: "" },
  icon: { type: String, default: "" },
  count: { type: [Number, String], default: null },
  collapsible: { type: Boolean, default: false },
  defaultOpen: { type: Boolean, default: false },
  tone: { type: String, default: "default" }, // "default" | "danger"
});
const open = ref(props.defaultOpen);
defineExpose({ open: () => (open.value = true), close: () => (open.value = false) });
</script>
