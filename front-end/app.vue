<template>
  <div class="bg-bg">
    <header>
      <my-header class="mb-2"/>
    </header>
    <NuxtPage />
    <footer>
      <my-footer class="mt-2"/>
    </footer>
    <ClientOnly><BottomNav /><ToastHost /><DialogHost /></ClientOnly>
    <AppUpdateBanner />
    <InstallPromptBanner />
  </div>
</template>



