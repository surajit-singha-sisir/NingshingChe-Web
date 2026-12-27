<script setup lang="ts">
import { computed } from 'vue';
import { formatMusicTime, useMusicPlayer } from '../composables/useMusicPlayer';
import { img } from '../../utils';
import type { Track } from '../types';

const props = withDefaults(defineProps<{ track: Track; tracks?: Track[]; loved?: boolean; showDownload?: boolean; cached?: boolean }>(), { tracks: undefined, loved: false, showDownload: false, cached: false });
const emit = defineEmits<{ love: [track: Track]; download: [track: Track] }>();
const player = useMusicPlayer();
const active = computed(() => player.current.value?.id === props.track.id);
function play(): void { void player.playTrack(props.track, props.tracks); }
</script>

<template>
  <li :class="['flex items-center gap-3 rounded-xl border p-3 transition sm:p-4', active ? 'border-brand bg-soft' : 'border-line bg-surface']">
    <button type="button" class="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line text-ink transition hover:border-brand hover:text-brand" :aria-label="`${track.title} ${active && player.playing.value ? 'বিরতি' : 'চালান'}`" @click="play">
      <i :class="active && player.playing.value ? 'fa-solid fa-pause' : 'fa-solid fa-play'" aria-hidden="true"></i>
    </button>
    <button type="button" class="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-soft text-left" :aria-label="`${track.title} চালান`" @click="play">
      <img v-if="track.image" class="h-full w-full object-cover" :src="img(track.image, 120)" :alt="track.title" loading="lazy" width="56" height="56" />
      <span v-else class="grid h-full place-items-center text-brand"><i class="fa-solid fa-music" aria-hidden="true"></i></span>
    </button>
    <div class="min-w-0 flex-1">
      <p class="truncate font-bold text-ink">{{ track.title }}</p>
      <p class="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
        <span>{{ track.artist || 'অজানা শিল্পী' }}</span><span v-if="track.album">{{ track.album }}</span>
        <span v-if="track.duration">{{ formatMusicTime(track.duration) }}</span>
        <span v-if="track.loves"><i class="fa-solid fa-heart mr-1 text-brand" aria-hidden="true"></i>{{ track.loves }}</span>
      </p>
    </div>
    <button v-if="showDownload" type="button" class="grid h-10 w-10 shrink-0 place-items-center rounded-full transition hover:bg-soft" :class="cached ? 'text-brand' : 'text-muted'" :aria-label="cached ? 'অফলাইনে সংরক্ষিত' : 'অফলাইনের জন্য ডাউনলোড'" @click="emit('download', track)"><i :class="cached ? 'fa-solid fa-circle-check' : 'fa-solid fa-download'" aria-hidden="true"></i></button>
    <button type="button" class="grid h-10 w-10 shrink-0 place-items-center rounded-full transition hover:bg-soft" :class="loved ? 'text-brand' : 'text-muted'" :aria-label="loved ? 'পছন্দ সরান' : 'পছন্দ করুন'" :aria-pressed="loved" @click="emit('love', track)"><i :class="loved ? 'fa-solid fa-heart' : 'fa-regular fa-heart'" aria-hidden="true"></i></button>
  </li>
</template>
