<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import AsyncState from '../components/AsyncState.vue';
import { api } from '../api';
import { useAsync } from '../composables/useAsync';
import { useMeta } from '../composables/useMeta';
import { bn, img } from '../../utils';
import type { Track } from '../types';

const { data, status, error, reload } = useAsync(() => api.music(80));
useMeta(() => ({ title: 'সঙ্গীত', path: '/music' }));

const audio = ref<HTMLAudioElement | null>(null);
const current = ref<Track | null>(null);
const playing = ref(false);
const position = ref(0);
const duration = ref(0);
const volume = ref(0.9);

const tracks = computed(() => data.value ?? []);

function play(track: Track): void {
  current.value = track;
  playing.value = true;
  void Promise.resolve().then(() => {
    const element = audio.value;
    if (!element) return;
    element.src = track.audio;
    element.volume = volume.value;
    void element.play().catch(() => { playing.value = false; });
  });
}

function toggle(): void {
  const element = audio.value;
  if (!element || !current.value) {
    if (tracks.value[0]) play(tracks.value[0]);
    return;
  }
  if (element.paused) { void element.play().catch(() => {}); } else { element.pause(); }
}

function step(delta: number): void {
  if (!tracks.value.length) return;
  const index = current.value ? tracks.value.findIndex((item) => item.id === current.value?.id) : -1;
  const next = tracks.value[(index + delta + tracks.value.length) % tracks.value.length];
  if (next) play(next);
}

function seek(event: Event): void {
  const value = Number((event.target as HTMLInputElement).value);
  if (audio.value) audio.value.currentTime = value;
}

function changeVolume(event: Event): void {
  volume.value = Number((event.target as HTMLInputElement).value);
  if (audio.value) audio.value.volume = volume.value;
}

const clock = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

watch(audio, (element) => {
  if (!element) return;
  element.addEventListener('timeupdate', () => { position.value = element.currentTime; });
  element.addEventListener('loadedmetadata', () => { duration.value = element.duration || 0; });
  element.addEventListener('play', () => { playing.value = true; });
  element.addEventListener('pause', () => { playing.value = false; });
  element.addEventListener('ended', () => step(1));
});

onBeforeUnmount(() => { audio.value?.pause(); });
</script>

<template>
  <div class="nc-container nc-page">
    <header class="mb-6 grid gap-2">
      <h1 class="nc-heading"><i class="fa-solid fa-music mr-2 text-brand" aria-hidden="true"></i>সঙ্গীত</h1>
      <p class="nc-subheading">বিষ্ণুপ্রিয়া মণিপুরি গান — শুনুন, খুঁজুন, সংগ্রহ করুন</p>
    </header>

    <AsyncState :status="status" :error="error" variant="player" @retry="reload">
      <div class="nc-panel mb-6 grid gap-4 p-4 sm:p-5">
        <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div class="flex min-w-0 items-center gap-3">
            <img v-if="current?.image" class="h-16 w-16 shrink-0 rounded-xl object-cover" :src="img(current.image, 200)" :alt="current.title" width="72" height="72" />
            <span v-else class="grid h-16 w-16 shrink-0 place-items-center rounded-xl bg-soft text-xl text-brand"><i class="fa-solid fa-music" aria-hidden="true"></i></span>
            <div class="min-w-0">
              <p class="truncate font-bold text-ink">{{ current?.title || 'একটি গান বেছে নিন' }}</p>
              <p class="truncate text-sm text-muted">{{ current?.artist || `${bn(tracks.length)} টি গান` }}</p>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <button type="button" class="nc-icon-button" aria-label="আগের গান" @click="step(-1)"><i class="fa-solid fa-backward-step" aria-hidden="true"></i></button>
            <button type="button" class="grid h-12 w-12 place-items-center rounded-full bg-brand text-accentink transition hover:bg-saffron hover:text-white" :aria-label="playing ? 'বিরতি' : 'চালান'" @click="toggle">
              <i :class="playing ? 'fa-solid fa-pause' : 'fa-solid fa-play'" aria-hidden="true"></i>
            </button>
            <button type="button" class="nc-icon-button" aria-label="পরের গান" @click="step(1)"><i class="fa-solid fa-forward-step" aria-hidden="true"></i></button>
          </div>
        </div>
        <div class="flex items-center gap-3 text-xs text-muted">
          <span class="w-10 text-right">{{ clock(position) }}</span>
          <input class="min-w-0 flex-1 accent-[#c96a12]" type="range" min="0" :max="duration || 0" step="1" :value="position" aria-label="গানের অবস্থান" @input="seek" />
          <span class="w-10">{{ clock(duration) }}</span>
          <input class="hidden w-24 accent-[#c96a12] sm:block" type="range" min="0" max="1" step="0.05" :value="volume" aria-label="শব্দ" @input="changeVolume" />
        </div>
        <audio ref="audio" preload="none"></audio>
      </div>

      <ul class="grid gap-3">
        <li v-for="track in tracks" :key="track.id" :class="['flex items-center gap-3 rounded-2xl border p-3 transition sm:p-4', current?.id === track.id ? 'border-brand bg-soft' : 'border-line bg-surface']">
          <button type="button" class="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line text-ink transition hover:border-brand hover:text-brand" :aria-label="`${track.title} চালান`" @click="play(track)">
            <i :class="current?.id === track.id && playing ? 'fa-solid fa-pause' : 'fa-solid fa-play'" aria-hidden="true"></i>
          </button>
          <div class="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-soft">
            <img v-if="track.image" class="h-full w-full object-cover" :src="img(track.image, 120)" :alt="track.title" loading="lazy" width="56" height="56" />
            <span v-else class="grid h-full place-items-center text-brand"><i class="fa-solid fa-music" aria-hidden="true"></i></span>
          </div>
          <div class="min-w-0 flex-1">
            <p class="truncate font-bold text-ink">{{ track.title }}</p>
            <p class="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
              <span>{{ track.artist || 'অজানা শিল্পী' }}</span>
              <span v-if="track.duration">{{ clock(track.duration) }}</span>
              <span v-if="track.loves"><i class="fa-solid fa-heart mr-1 text-saffron" aria-hidden="true"></i>{{ bn(track.loves) }}</span>
            </p>
          </div>
        </li>
      </ul>
    </AsyncState>
  </div>
</template>
