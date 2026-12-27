<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import AsyncState from '../components/AsyncState.vue';
import TrackRow from '../components/TrackRow.vue';
import { api } from '../api';
import { useAsync } from '../composables/useAsync';
import { useMeta } from '../composables/useMeta';
import { initializeAuth, useAuth } from '../composables/useAuth';
import { initializeMusicPlayer, formatMusicTime, useMusicPlayer } from '../composables/useMusicPlayer';
import { initializeReaderLibrary, useReaderLibrary } from '../composables/useReaderLibrary';
import { cacheTrack, cachedTrackIds, removeCachedTrack } from '../composables/useMusicOffline';
import { readerApi } from '../readerApi';
import { bn, img, toast } from '../../utils';
import type { Track } from '../types';

const { data, status, error, reload } = useAsync(() => api.music(200));
useMeta(() => ({ title: 'সঙ্গীত', path: '/music' }));
const { user } = useAuth();
const player = useMusicPlayer();
const library = useReaderLibrary();
const tab = ref('all');
const query = ref('');
const facet = ref('');
const showLyrics = ref(false);
const readerError = ref('');
const offlineIds = ref<string[]>([]);
const tabs = [
  { id: 'all', label: 'সব' }, { id: 'genres', label: 'ধরন' }, { id: 'artists', label: 'শিল্পী' },
  { id: 'albums', label: 'অ্যালবাম' }, { id: 'playlists', label: 'প্লেলিস্ট' },
  { id: 'loved', label: 'পছন্দের' }, { id: 'offline', label: 'অফলাইন' },
];
const tracks = computed(() => data.value ?? []);
const facetKey = computed(() => tab.value === 'genres' ? 'genre' : tab.value === 'artists' ? 'artist' : 'album');
const facetValues = computed(() => {
  if (!['genres', 'artists', 'albums'].includes(tab.value)) return [];
  return [...new Set(tracks.value.map((track) => track[facetKey.value]).filter((value): value is string => Boolean(value)))].sort();
});
const visibleTracks = computed(() => {
  const term = query.value.trim().toLocaleLowerCase('bn');
  let list = tracks.value;
  if (tab.value === 'loved') list = list.filter((track) => library.isLoved(track.id));
  if (tab.value === 'offline') list = list.filter((track) => offlineIds.value.includes(track.id));
  if (facet.value) list = list.filter((track) => track[facetKey.value] === facet.value);
  if (term) list = list.filter((track) => [track.title, track.artist, track.album, track.genre, track.lyrics].some((value) => value?.toLocaleLowerCase('bn').includes(term)));
  return list;
});
const lovedTracks = computed(() => tracks.value.filter((track) => library.isLoved(track.id)));
const queuedTracks = computed(() => player.queue.value);

function selectTab(id: string): void { tab.value = id; facet.value = ''; }
function seek(event: Event): void { player.seekMusic(Number((event.target as HTMLInputElement).value)); }
function volume(event: Event): void { player.changeMusicVolume(Number((event.target as HTMLInputElement).value)); }
function play(track: Track): void {
  const queue = visibleTracks.value.length ? visibleTracks.value : tracks.value;
  library.addHistory({ kind: 'track', id: track.id, title: track.title, path: `/music?track=${track.id}`, image: track.image, meta: track.artist, date: new Date().toISOString() });
  void player.playTrack(track, queue);
}
async function loveTrack(track: Track): Promise<void> {
  const next = !library.isLoved(track.id);
  library.setLoved(track.id, next);
  readerError.value = '';
  if (!user.value) return;
  try { await readerApi.toggleMusicLove(track.id, next); }
  catch { readerError.value = 'সার্ভারে পছন্দ সিঙ্ক করা যায়নি; এই ব্রাউজারে সংরক্ষিত আছে।'; }
}
async function downloadTrack(track: Track): Promise<void> {
  readerError.value = '';
  try {
    if (offlineIds.value.includes(track.id)) {
      await removeCachedTrack(track);
      toast('অফলাইন কপি সরানো হয়েছে');
    } else {
      await cacheTrack(track);
      toast('অফলাইনে শোনার জন্য সংরক্ষিত');
    }
    offlineIds.value = cachedTrackIds();
  } catch (cause) {
    readerError.value = cause instanceof Error ? cause.message : 'ডাউনলোড করা যায়নি।';
  }
}
async function syncLoved(): Promise<void> {
  if (!user.value) return;
  try {
    const ids = await readerApi.lovedTracks(user.value.id);
    for (const id of ids) library.setLoved(id, true);
  } catch { readerError.value = 'সার্ভারের পছন্দের তালিকা এখন লোড হচ্ছে না।'; }
}
watch(user, (value) => { if (value) void syncLoved(); });
watch(() => player.current.value?.id, () => { showLyrics.value = false; });
onMounted(() => {
  initializeMusicPlayer();
  initializeReaderLibrary();
  offlineIds.value = cachedTrackIds();
  void initializeAuth().then(() => { if (user.value) void syncLoved(); });
});
</script>

<template>
  <div class="nc-container nc-page">
    <header class="mb-6 grid gap-2 border-b border-line pb-5">
      <p class="text-xs font-bold uppercase tracking-[0.2em] text-brand">সাংস্কৃতিক আর্কাইভ</p>
      <h1 class="text-3xl font-extrabold text-ink sm:text-4xl"><i class="fa-solid fa-music mr-2 text-brand" aria-hidden="true"></i>সঙ্গীত</h1>
      <p class="text-muted">বিষ্ণুপ্রিয়া মণিপুরি গান — শুনুন, খুঁজুন, পছন্দ করুন ও অফলাইনে রাখুন</p>
    </header>

    <section class="mb-6 overflow-hidden rounded-2xl border border-line bg-surface">
      <div class="grid gap-5 p-4 sm:p-5 lg:grid-cols-[1fr_auto] lg:items-center">
        <div class="flex min-w-0 items-center gap-4">
          <img v-if="player.current.value?.image" :src="img(player.current.value.image, 240)" :alt="player.current.value.title" class="h-20 w-20 shrink-0 rounded-xl object-cover" width="80" height="80" />
          <span v-else class="grid h-20 w-20 shrink-0 place-items-center rounded-xl bg-soft text-2xl text-brand"><i class="fa-solid fa-music" aria-hidden="true"></i></span>
          <div class="min-w-0">
            <p class="text-xs font-bold uppercase tracking-wider text-brand">এখন বাজছে</p>
            <p class="mt-1 truncate text-lg font-bold text-ink">{{ player.current.value?.title || 'একটি গান বেছে নিন' }}</p>
            <p class="truncate text-sm text-muted">{{ player.current.value?.artist || `${bn(tracks.length)} টি গান` }}</p>
          </div>
        </div>
        <div class="flex items-center justify-center gap-3">
          <button type="button" class="nc-icon-button" aria-label="আগের গান" @click="player.stepMusic(-1)"><i class="fa-solid fa-backward-step" aria-hidden="true"></i></button>
          <button type="button" class="grid h-14 w-14 place-items-center rounded-full bg-brand text-xl text-accentink transition hover:opacity-90" :aria-label="player.playing.value ? 'বিরতি' : 'চালান'" @click="player.toggleMusic()"><i :class="player.playing.value ? 'fa-solid fa-pause' : 'fa-solid fa-play'" aria-hidden="true"></i></button>
          <button type="button" class="nc-icon-button" aria-label="পরের গান" @click="player.stepMusic(1)"><i class="fa-solid fa-forward-step" aria-hidden="true"></i></button>
        </div>
      </div>
      <div class="flex items-center gap-3 border-t border-line px-4 py-3 text-xs text-muted sm:px-5">
        <span class="w-10 text-right">{{ formatMusicTime(player.position.value) }}</span>
        <input class="min-w-0 flex-1 accent-[#29348f]" type="range" min="0" :max="player.duration.value || 0" step="1" :value="player.position.value" aria-label="গানের অবস্থান" @input="seek" />
        <span class="w-10">{{ formatMusicTime(player.duration.value) }}</span>
        <input class="hidden w-24 accent-[#29348f] sm:block" type="range" min="0" max="1" step="0.05" :value="player.volume.value" aria-label="শব্দ" @input="volume" />
      </div>
      <p v-if="player.error.value || readerError" class="border-t border-red-100 bg-red-50 px-5 py-2 text-sm text-red-700" role="alert">{{ player.error.value || readerError }}</p>
      <div v-if="player.current.value?.lyrics" class="border-t border-line px-5 py-3">
        <button type="button" class="inline-flex min-h-9 items-center gap-2 text-sm font-semibold text-brand" @click="showLyrics = !showLyrics"><i class="fa-solid fa-align-left" aria-hidden="true"></i>{{ showLyrics ? 'গীত লুকান' : 'গীত দেখুন' }}</button>
        <p v-if="showLyrics" class="mt-3 whitespace-pre-wrap text-sm leading-7 text-ink2">{{ player.current.value.lyrics }}</p>
      </div>
    </section>

    <div class="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
      <label class="flex min-h-11 flex-1 items-center gap-2 rounded-full border border-line bg-surface px-4 text-muted focus-within:border-brand">
        <i class="fa-solid fa-magnifying-glass text-xs" aria-hidden="true"></i><span class="sr-only">সঙ্গীত খুঁজুন</span>
        <input v-model="query" type="search" class="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none" placeholder="গান, শিল্পী, অ্যালবাম বা কথা খুঁজুন…" />
      </label>
      <span class="text-xs text-muted">{{ bn(visibleTracks.length) }} টি গান</span>
    </div>
    <div class="mb-6 flex gap-2 overflow-x-auto pb-2" role="tablist" aria-label="সঙ্গীতের বিভাগ">
      <button v-for="item in tabs" :key="item.id" type="button" role="tab" :aria-selected="tab === item.id" :class="['min-h-10 shrink-0 rounded-full border px-4 text-sm font-semibold transition', tab === item.id ? 'border-brand bg-brand text-accentink' : 'border-line bg-surface text-ink2 hover:border-brand']" @click="selectTab(item.id)">{{ item.label }}</button>
    </div>

    <div v-if="['genres', 'artists', 'albums'].includes(tab) && facetValues.length" class="mb-5 flex flex-wrap gap-2">
      <button type="button" :class="['rounded-full px-3 py-1.5 text-xs font-semibold', !facet ? 'bg-brand text-accentink' : 'bg-soft text-ink2']" @click="facet = ''">সব</button>
      <button v-for="value in facetValues" :key="value" type="button" :class="['rounded-full px-3 py-1.5 text-xs font-semibold', facet === value ? 'bg-brand text-accentink' : 'bg-soft text-ink2']" @click="facet = value">{{ value }}</button>
    </div>

    <AsyncState :status="status" :error="error" variant="music" @retry="reload">
      <ul v-if="visibleTracks.length" class="grid gap-3 lg:grid-cols-2">
        <TrackRow v-for="track in visibleTracks" :key="track.id" :track="track" :tracks="visibleTracks" :loved="library.isLoved(track.id)" show-download :cached="offlineIds.includes(track.id)" @love="loveTrack" @download="downloadTrack" />
      </ul>
      <div v-else class="nc-empty">
        <i class="fa-solid fa-music text-3xl text-brand" aria-hidden="true"></i>
        <p v-if="tab === 'offline'">এখনো কোনো গান অফলাইনে সংরক্ষণ করা হয়নি। গানের পাশে ডাউনলোড আইকনে চাপুন।</p>
        <p v-else-if="tab === 'loved'">এখনো পছন্দের গান নেই। হৃদয়ে চাপ দিয়ে সংগ্রহ করুন।</p>
        <p v-else>এই অনুসন্ধানে কোনো গান পাওয়া যায়নি।</p>
      </div>
    </AsyncState>

    <section v-if="tab === 'playlists'" class="mt-8 grid gap-4 md:grid-cols-2">
      <div class="rounded-2xl border border-line bg-surface p-5"><h2 class="text-xl font-bold text-ink">পছন্দের প্লেলিস্ট</h2><p class="mt-2 text-sm text-muted">{{ bn(lovedTracks.length) }} টি গান · এই ব্রাউজারে সংরক্ষিত</p><button type="button" class="nc-btn-primary mt-4" :disabled="!lovedTracks.length" @click="lovedTracks[0] && play(lovedTracks[0])"><i class="fa-solid fa-play" aria-hidden="true"></i> প্লেলিস্ট চালান</button></div>
      <div class="rounded-2xl border border-line bg-surface p-5"><h2 class="text-xl font-bold text-ink">বর্তমান সারি</h2><p class="mt-2 text-sm text-muted">{{ bn(queuedTracks.length) }} টি গান · ব্রাউজারে মনে রাখা হয়</p><button type="button" class="nc-btn-secondary mt-4" :disabled="!queuedTracks.length" @click="queuedTracks[0] && play(queuedTracks[0])"><i class="fa-solid fa-list-ol" aria-hidden="true"></i> সারি খুলুন</button></div>
    </section>
  </div>
</template>
