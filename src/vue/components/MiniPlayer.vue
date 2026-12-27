<script setup lang="ts">
import { onMounted } from 'vue';
import { formatMusicTime, initializeMusicPlayer, useMusicPlayer } from '../composables/useMusicPlayer';
import { img } from '../../utils';

const player = useMusicPlayer();
onMounted(initializeMusicPlayer);
function onSeek(event: Event): void {
  player.seekMusic(Number((event.target as HTMLInputElement).value));
}
</script>

<template>
  <aside v-if="player.current.value" class="fixed inset-x-0 bottom-16 z-[65] border-t border-line bg-surface/95 px-3 py-2 shadow-[0_-8px_30px_rgba(23,27,46,0.12)] backdrop-blur md:bottom-0 md:px-6" aria-label="এখন বাজছে">
    <div class="mx-auto flex max-w-shell items-center gap-3">
      <router-link to="/music" class="flex min-w-0 flex-1 items-center gap-3">
        <img v-if="player.current.value.image" :src="img(player.current.value.image, 120)" alt="" class="h-11 w-11 shrink-0 rounded-xl object-cover" />
        <span v-else class="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-soft text-brand"><i class="fa-solid fa-music" aria-hidden="true"></i></span>
        <span class="min-w-0"><span class="block truncate text-sm font-bold text-ink">{{ player.current.value.title }}</span><span class="block truncate text-xs text-muted">{{ player.current.value.artist || 'নিংশিং চে' }}</span></span>
      </router-link>
      <div class="hidden w-40 items-center gap-2 text-[11px] text-muted sm:flex">
        <span>{{ formatMusicTime(player.position.value) }}</span>
        <input class="min-w-0 flex-1 accent-[#29348f]" type="range" min="0" :max="player.duration.value || 0" step="1" :value="player.position.value" aria-label="গানের অবস্থান" @input="onSeek" />
        <span>{{ formatMusicTime(player.duration.value) }}</span>
      </div>
      <button type="button" class="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand text-accentink" :aria-label="player.playing.value ? 'বিরতি' : 'চালান'" @click="player.toggleMusic()"><i :class="player.playing.value ? 'fa-solid fa-pause' : 'fa-solid fa-play'" aria-hidden="true"></i></button>
      <button type="button" class="hidden h-10 w-10 shrink-0 place-items-center rounded-full border border-line text-ink sm:grid" aria-label="পরের গান" @click="player.stepMusic(1)"><i class="fa-solid fa-forward-step" aria-hidden="true"></i></button>
      <button type="button" class="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted transition hover:bg-soft hover:text-ink" aria-label="প্লেয়ার বন্ধ করুন" @click="player.closeMusicPlayer()"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
    </div>
    <p v-if="player.error.value" class="mx-auto mt-1 max-w-shell text-xs text-red-600" role="alert">{{ player.error.value }}</p>
  </aside>
</template>
