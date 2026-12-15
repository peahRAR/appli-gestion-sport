<template>
  <div class="container mx-auto min-h-screen max-w-3xl px-4 py-6 text-text">
    <p v-if="error" class="rounded-md bg-red-600/10 p-3 text-sm text-red-700 dark:text-red-300">{{ error }}</p>
    <p v-else-if="!rules" class="text-sm text-text-muted">Chargement du règlement…</p>
    <template v-else>
      <h1 class="mb-2 text-2xl font-bold">{{ rules.title }}</h1>
      <p v-if="rules.intro" class="mb-6 text-sm text-text-muted">{{ rules.intro }}</p>
      <section v-for="(section, i) in rules.sections" :key="i" :id="`article-${i + 1}`" class="mb-6 scroll-mt-4">
        <h2 class="mb-2 text-lg font-semibold">{{ section.title }}</h2>
        <p class="whitespace-pre-line text-sm leading-relaxed">{{ section.content }}</p>
      </section>
      <p v-if="rules.footer" class="text-xs text-text-muted">{{ rules.footer }}</p>
    </template>
  </div>
</template>

<script setup>
const rules = ref(null);
const error = ref("");

onMounted(async () => {
  try {
    const res = await fetch("/json/rules.json", { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    rules.value = await res.json();
  } catch (e) {
    console.error(e);
    error.value = "Impossible de charger le règlement.";
  }
});
</script>
