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
  <aside v-if="player.current.value" class="fixed inset-x-0 bottom-[calc(4rem_+_1px_+_env(safe-area-inset-bottom))] z-[75] border-t border-line bg-surface/95 px-3 py-2 shadow-[0_-8px_30px_rgba(23,27,46,0.12)] backdrop-blur md:bottom-0 md:px-6" aria-label="এখন বাজছে">
    <div class="mx-auto max-w-shell">
      <div class="flex items-center gap-2">
        <router-link to="/music" class="flex min-w-0 flex-1 items-center gap-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand" aria-label="সম্পূর্ণ মিউজিক প্লেয়ার খুলুন">
          <img v-if="player.current.value.image" :src="img(player.current.value.image, 120)" alt="" class="h-11 w-11 shrink-0 rounded-xl object-cover" width="44" height="44" />
          <span v-else class="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-soft text-brand"><i class="fa-solid fa-music" aria-hidden="true"></i></span>
          <span class="min-w-0"><span class="block truncate text-sm font-bold text-ink">{{ player.current.value.title }}</span><span class="block truncate text-xs text-muted">{{ player.current.value.artist || 'নিংশিং চে' }}</span></span>
        </router-link>
        <div class="flex shrink-0 items-center gap-1">
          <button type="button" class="hidden h-9 w-9 place-items-center rounded-full text-ink transition hover:bg-soft sm:grid" aria-label="আগের গান" :disabled="!player.queue.value.length" @click="player.stepMusic(-1)"><i class="fa-solid fa-backward-step" aria-hidden="true"></i></button>
          <button type="button" class="grid h-10 w-10 place-items-center rounded-full bg-brand text-accentink transition hover:opacity-90" :aria-label="player.playing.value ? 'বিরতি' : 'চালান'" @click="player.toggleMusic()">
            <i v-if="player.buffering.value" class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i><i v-else :class="player.playing.value ? 'fa-solid fa-pause' : 'fa-solid fa-play'" aria-hidden="true"></i>
          </button>
          <button type="button" class="grid h-9 w-9 place-items-center rounded-full text-ink transition hover:bg-soft" aria-label="পরের গান" :disabled="!player.queue.value.length" @click="player.stepMusic(1)"><i class="fa-solid fa-forward-step" aria-hidden="true"></i></button>
          <button type="button" class="hidden h-9 w-9 place-items-center rounded-full border transition lg:grid" :class="player.shuffle.value ? 'border-brand bg-brand text-accentink' : 'border-line text-muted hover:text-brand'" :aria-label="player.shuffle.value ? 'শাফেল বন্ধ' : 'শাফেল চালু'" :aria-pressed="player.shuffle.value" @click="player.toggleShuffle"><i class="fa-solid fa-shuffle" aria-hidden="true"></i></button>
          <button type="button" class="relative hidden h-9 w-9 place-items-center rounded-full border transition lg:grid" :class="player.repeatMode.value !== 'off' ? 'border-brand bg-brand text-accentink' : 'border-line text-muted hover:text-brand'" aria-label="রিপিট মোড পরিবর্তন" @click="player.cycleRepeat()"><i class="fa-solid fa-repeat" aria-hidden="true"></i><span v-if="player.repeatMode.value === 'one'" class="absolute -right-1 -top-1 grid h-4 w-4 place-items-center rounded-full bg-brand text-[9px] font-bold text-accentink">১</span></button>
          <router-link to="/music" class="hidden h-9 w-9 place-items-center rounded-full text-muted transition hover:bg-soft hover:text-brand sm:grid" aria-label="অ্যাডভান্সড কন্ট্রোল"><i class="fa-solid fa-expand" aria-hidden="true"></i></router-link>
          <button type="button" class="grid h-9 w-9 place-items-center rounded-full text-muted transition hover:bg-soft hover:text-ink" aria-label="প্লেয়ার বন্ধ করুন" @click="player.closeMusicPlayer()"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
        </div>
      </div>
      <div class="mt-1 flex items-center gap-2 text-[10px] tabular-nums text-muted sm:text-[11px]">
        <span class="w-9 text-right">{{ formatMusicTime(player.position.value) }}</span>
        <input class="min-w-0 flex-1 accent-[#29348f]" type="range" min="0" :max="player.duration.value || 0" step="0.1" :value="player.position.value" aria-label="গানের অবস্থান" @input="onSeek" />
        <span class="w-9">{{ formatMusicTime(player.duration.value) }}</span>
      </div>
    </div>
    <p v-if="player.error.value" class="mx-auto mt-1 max-w-shell text-xs text-red-600" role="alert">{{ player.error.value }}</p>
  </aside>
</template>
