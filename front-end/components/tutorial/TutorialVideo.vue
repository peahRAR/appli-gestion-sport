<template>
  <div>
  <div class="relative aspect-video w-full overflow-hidden rounded-xl bg-black">
    <!-- Façade : seule la miniature (CDN YouTube) est chargée tant qu'on n'a pas appuyé -->
    <button v-if="!activated" type="button" class="group absolute inset-0 h-full w-full"
      :aria-label="`Lire la vidéo : ${title}`" @click="activate">
      <img :src="`https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`" alt="" loading="lazy"
        class="h-full w-full object-cover opacity-90 transition group-hover:opacity-100" />
      <span class="absolute inset-0 flex items-center justify-center">
        <span class="flex h-16 w-16 items-center justify-center rounded-full bg-black/70 text-white shadow-lg">
          <Icon name="ph:play-fill" class="h-8 w-8" />
        </span>
      </span>
    </button>
    <div v-else ref="host" class="absolute inset-0 h-full w-full" />
  </div>
  <div v-if="activated && !free" class="mt-2 flex justify-end">
    <button type="button" class="flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold"
      :class="looping ? 'border-accent bg-accent text-accent-fg' : 'border-border bg-surface text-text'"
      :aria-pressed="looping" @click="looping = !looping">
      <Icon name="ph:repeat-bold" class="h-4 w-4" /> En boucle
    </button>
  </div>
  </div>
</template>

<script setup>
// Lecteur YouTube intégré (youtube-nocookie) : la vidéo vient directement de
// YouTube, rien ne passe par le serveur du club.
// Découpage : la lecture est maintenue entre `start` et `end`. Au démarrage,
// en boucle, après la fin ou si l'on recule dans la barre, on revient au
// début de la technique : l'intro et l'outro ne sont jamais lues.
const props = defineProps({
  youtubeId: { type: String, required: true },
  start: { type: Number, default: null },
  end: { type: Number, default: null },
  title: { type: String, default: "" },
  autostart: { type: Boolean, default: false },
  /** Lecteur sans découpage (outil de saisie des temps dans la gestion). */
  free: { type: Boolean, default: false },
  loop: { type: Boolean, default: true },
});

const activated = ref(props.autostart);
const looping = ref(props.loop);
const host = ref(null);
let player = null;
let timer = null;

const segStart = () => (props.free ? 0 : props.start ?? 0);
const segEnd = () => (props.free ? null : props.end);

function loadApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!window.__ytApiPromise) {
    window.__ytApiPromise = new Promise((resolve, reject) => {
      const previous = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        previous?.();
        resolve(window.YT);
      };
      const s = document.createElement("script");
      s.src = "https://www.youtube.com/iframe_api";
      s.onerror = () => {
        window.__ytApiPromise = null;
        reject(new Error("YouTube indisponible"));
      };
      document.head.appendChild(s);
    });
  }
  return window.__ytApiPromise;
}

function tick() {
  if (!player?.getCurrentTime || props.free) return;
  const t = player.getCurrentTime();
  const start = segStart();
  const end = segEnd();
  if (t < start - 0.4) player.seekTo(start, true);
  else if (end != null && t >= end - 0.05) onSegmentEnd();
}

function onSegmentEnd() {
  if (looping.value) {
    player.seekTo(segStart(), true);
    player.playVideo();
  } else {
    player.pauseVideo();
    player.seekTo(segStart(), true);
  }
}

async function mountPlayer() {
  const YT = await loadApi();
  await nextTick();
  if (!host.value) return;
  player = new YT.Player(host.value, {
    host: "https://www.youtube-nocookie.com",
    videoId: props.youtubeId,
    width: "100%",
    height: "100%",
    playerVars: {
      autoplay: 1,
      playsinline: 1,
      rel: 0,
      modestbranding: 1,
      ...(segStart() ? { start: Math.floor(segStart()) } : {}),
      ...(segEnd() != null ? { end: Math.ceil(segEnd()) } : {}),
    },
    events: {
      onReady: e => e.target.playVideo(),
      onStateChange: e => {
        // Fin atteinte (paramètre `end` ou fin réelle de la vidéo).
        if (e.data === YT.PlayerState.ENDED && !props.free) onSegmentEnd();
      },
    },
  });
  timer = setInterval(tick, 250);
}

async function activate() {
  activated.value = true;
  await mountPlayer();
}

function destroy() {
  clearInterval(timer);
  timer = null;
  try { player?.destroy(); } catch { /* déjà détruit */ }
  player = null;
}

onMounted(() => { if (activated.value) mountPlayer(); });
onBeforeUnmount(destroy);

defineExpose({
  /** Temps courant (s), pour « Début ici » / « Fin ici » dans la gestion. */
  currentTime: () => (player?.getCurrentTime ? player.getCurrentTime() : null),
});
</script>
