<template>
  <div
    class="sticky top-0 z-40 flex items-center justify-between gap-3 border-b border-border bg-surface/95 px-3 py-2 text-text backdrop-blur"
    style="padding-top: max(0.5rem, env(safe-area-inset-top))"
  >
    <NuxtLink to="/" aria-label="Accueil — cours">
      <img :src="logoSrc" alt="MMA Baisieux" class="h-10 w-auto object-contain md:h-14" />
    </NuxtLink>
    <!-- Pastille permanente des avertissements (lien vers le détail dans le profil) -->
    <ClientOnly>
      <StrikeIndicator v-if="session.authenticated" />
    </ClientOnly>
  </div>
</template>

<script>
import { useTheme } from "~/composables/useTheme";
import { readSession } from "~/composables/useSession";

// La navigation se fait par la barre du bas (BottomNav.vue).
export default {
  name: "Header",
  setup() {
    const { isDark } = useTheme();
    return { isDark };
  },
  data() {
    return { session: readSession() };
  },
  computed: {
    logoSrc() {
      // Served directly as a static PNG (bypassing @nuxt/image/IPX): the logo
      // is small and this guarantees the transparent background is never
      // lost or altered by a lossy webp re-encode.
      return this.isDark ? "/newLogo/logoBlackTheme.png" : "/newLogo/logo2026_whiteTheme.png";
    },
  },
  created() {
    // Jeton expiré : retour à l'accueil (écran de connexion), comme avant.
    if (localStorage.getItem("accessToken") && !this.session.authenticated) {
      localStorage.removeItem("accessToken");
      if (this.$route.path !== "/") document.location.href = "/";
    }
  },
};
</script>
