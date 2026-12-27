<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { formatMusicTime, useMusicPlayer } from '../composables/useMusicPlayer';
import { bn, img } from '../../utils';
import type { Track } from '../types';

const player = useMusicPlayer();
const showQueue = ref(false);
const showLyrics = ref(false);
const sleepMinutes = ref<number | null>(null);
const rates = [0.75, 1, 1.25, 1.5, 2];
const queue = computed(() => player.queue.value);
const repeatLabel = computed(() => player.repeatMode.value === 'all' ? 'সব রিপিট' : player.repeatMode.value === 'one' ? 'একই গান' : 'রিপিট বন্ধ');
const sleepLabel = computed(() => player.sleepTimerRemaining.value === null ? 'স্লিপ টাইমার' : formatMusicTime(player.sleepTimerRemaining.value));

function play(track: Track): void { void player.playTrack(track, queue.value.length ? queue.value : undefined); }
function seek(event: Event): void { player.seekMusic(Number((event.target as HTMLInputElement).value)); }
function volume(event: Event): void { player.changeMusicVolume(Number((event.target as HTMLInputElement).value)); }
function rate(event: Event): void { player.setPlaybackRate(Number((event.target as HTMLSelectElement).value)); }
function sleep(event: Event): void {
  const value = Number((event.target as HTMLSelectElement).value);
  sleepMinutes.value = value > 0 ? value : null;
  player.setSleepTimer(value > 0 ? value : null);
}
function clearSleep(): void { sleepMinutes.value = null; player.clearSleepTimer(); }

watch(() => player.current.value?.id, () => { showLyrics.value = false; });
watch(() => player.sleepTimerEndsAt.value, (value) => { if (!value) sleepMinutes.value = null; });
</script>

<template>
  <section class="mb-6 overflow-hidden rounded-3xl border border-line bg-surface shadow-card" aria-label="সম্পূর্ণ মিউজিক প্লেয়ার">
    <div class="bg-gradient-to-br from-brand/10 via-surface to-surface p-4 sm:p-6">
      <div class="flex items-center gap-4">
        <img v-if="player.current.value?.image" :src="img(player.current.value.image, 360)" :alt="player.current.value.title" class="h-24 w-24 shrink-0 rounded-2xl object-cover shadow-lg sm:h-28 sm:w-28" width="112" height="112" />
        <span v-else class="grid h-24 w-24 shrink-0 place-items-center rounded-2xl bg-soft text-4xl text-brand sm:h-28 sm:w-28"><i class="fa-solid fa-music" aria-hidden="true"></i></span>
        <div class="min-w-0 flex-1">
          <p class="text-xs font-bold uppercase tracking-[0.16em] text-brand">এখন বাজছে</p>
          <h2 class="mt-2 truncate text-xl font-extrabold text-ink sm:text-2xl">{{ player.current.value?.title || 'একটি গান বেছে নিন' }}</h2>
          <p class="mt-1 truncate text-sm text-muted">{{ player.current.value?.artist || `${bn(queue.length)} টি গানে সারি` }}</p>
          <p v-if="player.buffering.value" class="mt-2 flex items-center gap-2 text-xs text-brand" role="status"><i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> লোড হচ্ছে…</p>
        </div>
      </div>

      <div class="mt-6">
        <input class="w-full accent-[#29348f]" type="range" min="0" :max="player.duration.value || 0" step="0.1" :value="player.position.value" :disabled="!player.current.value" aria-label="গানের অবস্থান" @input="seek" />
        <div class="mt-1 flex justify-between text-xs tabular-nums text-muted"><span>{{ formatMusicTime(player.position.value) }}</span><span>{{ formatMusicTime(player.duration.value) }}</span></div>
      </div>

      <div class="mt-4 flex flex-wrap items-center justify-center gap-2">
        <button type="button" class="grid h-10 w-10 place-items-center rounded-full border transition" :class="player.shuffle.value ? 'border-brand bg-brand text-accentink' : 'border-line text-muted hover:text-brand'" :aria-label="player.shuffle.value ? 'শাফেল বন্ধ' : 'শাফেল চালু'" :aria-pressed="player.shuffle.value" :disabled="!queue.length" @click="player.toggleShuffle"><i class="fa-solid fa-shuffle" aria-hidden="true"></i></button>
        <button type="button" class="grid h-11 w-11 place-items-center rounded-full text-ink transition hover:bg-soft" aria-label="আগের গান" :disabled="!queue.length" @click="player.stepMusic(-1)"><i class="fa-solid fa-backward-step" aria-hidden="true"></i></button>
        <button type="button" class="grid h-10 w-10 place-items-center rounded-full text-muted transition hover:bg-soft hover:text-brand" aria-label="১০ সেকেন্ড পিছনে" :disabled="!player.current.value" @click="player.seekBy(-10)"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i></button>
        <button type="button" class="grid h-16 w-16 place-items-center rounded-full bg-brand text-2xl text-accentink shadow-lg transition hover:opacity-90" :aria-label="player.playing.value ? 'বিরতি' : 'চালান'" @click="player.toggleMusic()"><i :class="player.playing.value ? 'fa-solid fa-pause' : 'fa-solid fa-play'" aria-hidden="true"></i></button>
        <button type="button" class="grid h-10 w-10 place-items-center rounded-full text-muted transition hover:bg-soft hover:text-brand" aria-label="১০ সেকেন্ড সামনে" :disabled="!player.current.value" @click="player.seekBy(10)"><i class="fa-solid fa-rotate-right" aria-hidden="true"></i></button>
        <button type="button" class="grid h-11 w-11 place-items-center rounded-full text-ink transition hover:bg-soft" aria-label="পরের গান" :disabled="!queue.length" @click="player.stepMusic(1)"><i class="fa-solid fa-forward-step" aria-hidden="true"></i></button>
        <button type="button" class="relative grid h-10 w-10 place-items-center rounded-full border transition" :class="player.repeatMode.value !== 'off' ? 'border-brand bg-brand text-accentink' : 'border-line text-muted hover:text-brand'" :aria-label="`রিপিট: ${repeatLabel}`" @click="player.cycleRepeat()"><i class="fa-solid fa-repeat" aria-hidden="true"></i><span v-if="player.repeatMode.value === 'one'" class="absolute -right-1 -top-1 grid h-4 w-4 place-items-center rounded-full bg-brand text-[9px] font-bold text-accentink">১</span></button>
      </div>
      <p class="mt-2 text-center text-xs text-muted">{{ repeatLabel }}<span v-if="player.shuffle.value"> · শাফেল চালু</span></p>

      <div class="mt-5 grid gap-4 sm:grid-cols-2">
        <label class="flex items-center gap-3 text-xs font-semibold text-ink2"><span class="w-12 shrink-0">শব্দ</span><input class="min-w-0 flex-1 accent-[#29348f]" type="range" min="0" max="1" step="0.05" :value="player.volume.value" aria-label="শব্দ" @input="volume" /><span class="w-8 text-right tabular-nums text-muted">{{ Math.round(player.volume.value * 100) }}%</span></label>
        <label class="flex items-center gap-3 text-xs font-semibold text-ink2"><span class="w-12 shrink-0">গতি</span><select class="min-w-0 flex-1 rounded-xl border border-line bg-background px-3 py-2 text-ink outline-none focus:border-brand" :value="player.playbackRate.value" aria-label="প্লেব্যাক স্পিড" @change="rate"><option v-for="rate in rates" :key="rate" :value="rate">{{ rate }}×</option></select></label>
      </div>

      <div class="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
        <button type="button" class="inline-flex min-h-10 items-center gap-2 rounded-full border border-line px-4 text-xs font-semibold text-ink2 transition hover:border-brand hover:text-brand" :aria-expanded="showQueue" @click="showQueue = !showQueue"><i class="fa-solid fa-list-ol" aria-hidden="true"></i> সারি ({{ bn(queue.length) }})</button>
        <label class="inline-flex min-h-10 items-center gap-2 rounded-full border border-line px-3 text-xs font-semibold text-ink2"><i class="fa-regular fa-clock" aria-hidden="true"></i><span class="sr-only">স্লিপ টাইমার</span><select class="max-w-40 bg-transparent text-ink outline-none" :value="player.sleepTimerEndsAt.value ? sleepMinutes : ''" aria-label="স্লিপ টাইমার" @change="sleep"><option value="">স্লিপ টাইমার</option><option :value="15">১৫ মিনিট</option><option :value="30">৩০ মিনিট</option><option :value="45">৪৫ মিনিট</option><option :value="60">৬০ মিনিট</option></select></label>
        <span v-if="player.sleepTimerRemaining.value !== null" class="text-xs tabular-nums text-brand">{{ sleepLabel }} বাকি</span>
        <button v-if="player.sleepTimerEndsAt.value" type="button" class="min-h-10 px-2 text-xs font-semibold text-muted hover:text-brand" @click="clearSleep">বন্ধ</button>
      </div>
      <p v-if="player.notice.value" class="mt-3 text-center text-xs text-brand" role="status">{{ player.notice.value }}</p>
      <p v-if="player.error.value" class="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">{{ player.error.value }}</p>
    </div>

    <div v-if="player.current.value?.lyrics" class="border-t border-line px-5 py-4">
      <button type="button" class="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-brand" @click="showLyrics = !showLyrics"><i class="fa-solid fa-align-left" aria-hidden="true"></i>{{ showLyrics ? 'গীত লুকান' : 'গীত দেখুন' }}</button>
      <p v-if="showLyrics" class="mt-3 whitespace-pre-wrap text-sm leading-7 text-ink2">{{ player.current.value.lyrics }}</p>
    </div>

    <div v-if="showQueue" class="border-t border-line bg-soft/40 p-4 sm:p-5">
      <div class="mb-3 flex items-center justify-between"><h2 class="font-bold text-ink">বর্তমান সারি</h2><span class="text-xs text-muted">{{ bn(queue.length) }} গান</span></div>
      <ol v-if="queue.length" class="max-h-96 grid gap-2 overflow-y-auto pr-1">
        <li v-for="(track, index) in queue" :key="track.id" :class="['rounded-xl border p-2', player.current.value?.id === track.id ? 'border-brand bg-surface' : 'border-transparent']">
          <button type="button" class="flex w-full items-center gap-3 rounded-lg p-2 text-left transition hover:bg-surface" :aria-label="`${track.title} ${player.current.value?.id === track.id && player.playing.value ? 'বিরতি' : 'চালান'}`" @click="play(track)">
            <span class="w-6 shrink-0 text-center text-xs tabular-nums text-muted">{{ bn(index + 1) }}</span>
            <img v-if="track.image" :src="img(track.image, 96)" alt="" class="h-10 w-10 shrink-0 rounded-lg object-cover" loading="lazy" />
            <span v-else class="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-soft text-brand"><i class="fa-solid fa-music" aria-hidden="true"></i></span>
            <span class="min-w-0 flex-1"><span class="block truncate text-sm font-bold text-ink">{{ track.title }}</span><span class="mt-1 block truncate text-xs text-muted">{{ track.artist || 'অজানা শিল্পী' }}</span></span>
            <i v-if="player.current.value?.id === track.id && player.playing.value" class="fa-solid fa-pause text-brand" aria-hidden="true"></i><i v-else class="fa-solid fa-play text-muted" aria-hidden="true"></i>
          </button>
        </li>
      </ol>
      <p v-else class="py-6 text-center text-sm text-muted">সারি খালি। কোনো গান বেছে নিন।</p>
    </div>
  </section>
</template>
