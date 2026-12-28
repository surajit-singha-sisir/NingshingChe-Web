<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import AsyncState from '../components/AsyncState.vue';
import CassetteTrackCard from '../components/CassetteTrackCard.vue';
import AdvancedMusicPlayer from '../components/AdvancedMusicPlayer.vue';
import { api } from '../api';
import { useAsync } from '../composables/useAsync';
import { useMeta } from '../composables/useMeta';
import { initializeAuth, useAuth } from '../composables/useAuth';
import { initializeMusicPlayer, useMusicPlayer } from '../composables/useMusicPlayer';
import { initializeReaderLibrary, useReaderLibrary } from '../composables/useReaderLibrary';
import { cacheTrack, cachedTrackIds, removeCachedTrack } from '../composables/useMusicOffline';
import { readerApi } from '../readerApi';
import { bn, img, toast } from '../../utils';
import type { Track } from '../types';

const { data, status, error, reload } = useAsync(() => api.music(200));
useMeta(() => ({
  title: 'সঙ্গীত',
  description: 'বিষ্ণুপ্রিয়া মণিপুরি গান ও সঙ্গীত সংগ্রহ।',
  image: data.value?.[0]?.image || undefined,
  path: '/music',
}));
const { user } = useAuth();
const player = useMusicPlayer();
const library = useReaderLibrary();
const tab = ref('all');
const query = ref('');
const facet = ref('');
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
const pageSize = 12;
const currentPage = ref(1);
const pageCount = computed(() => Math.max(1, Math.ceil(visibleTracks.value.length / pageSize)));
const paginatedTracks = computed(() => {
  const start = (currentPage.value - 1) * pageSize;
  return visibleTracks.value.slice(start, start + pageSize);
});
watch([tab, query, facet, tracks], () => { currentPage.value = 1; });
watch(pageCount, (count) => {
  if (currentPage.value > count) currentPage.value = count;
});
const lovedTracks = computed(() => tracks.value.filter((track) => library.isLoved(track.id)));
const queuedTracks = computed(() => player.queue.value);
const playlistPanels = computed(() => [
  {
    id: 'loved',
    title: 'পছন্দের প্লেলিস্ট',
    description: 'এই ব্রাউজারে সংরক্ষিত',
    tracks: lovedTracks.value,
    action: 'প্লেলিস্ট চালান',
    icon: 'fa-play',
  },
  {
    id: 'queue',
    title: 'বর্তমান সারি',
    description: 'ব্রাউজারে মনে রাখা হয়',
    tracks: queuedTracks.value,
    action: 'সারি খুলুন',
    icon: 'fa-list-ol',
  },
]);

function selectTab(id: string): void {
  tab.value = id;
  facet.value = '';
  currentPage.value = 1;
}
function goToPage(pageNumber: number): void {
  if (!Number.isFinite(pageNumber)) return;
  currentPage.value = Math.min(pageCount.value, Math.max(1, Math.trunc(pageNumber)));
  if (typeof document !== 'undefined') {
    document.getElementById('music-list')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}
function changePage(event: Event): void {
  goToPage(Number((event.target as HTMLSelectElement).value));
}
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

    <AdvancedMusicPlayer />
    <p v-if="readerError" class="mb-6 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{{ readerError }}</p>

    <div class="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
      <label class="flex min-h-11 flex-1 items-center gap-2 rounded-full border border-line bg-surface px-4 text-muted focus-within:border-brand">
        <i class="fa-solid fa-magnifying-glass text-xs" aria-hidden="true"></i><span class="sr-only">সঙ্গীত খুঁজুন</span>
        <input v-model="query" type="search" class="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none" placeholder="গান, শিল্পী, অ্যালবাম বা কথা খুঁজুন…" />
      </label>
      <span class="text-xs text-muted">{{ bn(visibleTracks.length) }} টি গান</span>
    </div>
    <div class="no-scrollbar mb-6 flex gap-2 overflow-x-auto pb-2" role="tablist" aria-label="সঙ্গীতের বিভাগ">
      <button v-for="item in tabs" :key="item.id" type="button" role="tab" :aria-selected="tab === item.id" :class="['min-h-10 shrink-0 rounded-full border px-4 text-sm font-semibold transition', tab === item.id ? 'border-brand bg-brand text-accentink' : 'border-line bg-surface text-ink2 hover:border-brand']" @click="selectTab(item.id)">{{ item.label }}</button>
    </div>

    <div v-if="['genres', 'artists', 'albums'].includes(tab) && facetValues.length" class="mb-5 flex flex-wrap gap-2">
      <button type="button" :class="['rounded-full px-3 py-1.5 text-xs font-semibold', !facet ? 'bg-brand text-accentink' : 'bg-soft text-ink2']" @click="facet = ''">সব</button>
      <button v-for="value in facetValues" :key="value" type="button" :class="['rounded-full px-3 py-1.5 text-xs font-semibold', facet === value ? 'bg-brand text-accentink' : 'bg-soft text-ink2']" @click="facet = value">{{ value }}</button>
    </div>

    <AsyncState :status="status" :error="error" variant="music" @retry="reload">
      <div v-if="visibleTracks.length">
        <ul id="music-list" class="grid scroll-mt-6 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <li v-for="track in paginatedTracks" :key="track.id" class="min-w-0">
            <CassetteTrackCard :track="track" :tracks="visibleTracks" :loved="library.isLoved(track.id)" show-download :cached="offlineIds.includes(track.id)" @love="loveTrack" @download="downloadTrack" />
          </li>
        </ul>
        <nav v-if="pageCount > 1" class="mt-6 flex flex-wrap items-center justify-center gap-2" aria-label="সঙ্গীত পৃষ্ঠা">
          <button type="button" class="min-h-10 rounded-full border border-line bg-surface px-4 text-sm font-semibold text-ink2 transition hover:border-brand disabled:opacity-50" :disabled="currentPage === 1" @click="goToPage(currentPage - 1)">পূর্ববর্তী</button>
          <label class="flex min-h-10 items-center gap-2 text-sm text-muted">
            <span>পৃষ্ঠা</span>
            <select class="rounded-xl border border-line bg-surface px-3 py-2 text-ink outline-none focus:border-brand" :value="currentPage" aria-label="সঙ্গীত পৃষ্ঠা নির্বাচন" @change="changePage">
              <option v-for="pageNumber in pageCount" :key="pageNumber" :value="pageNumber">{{ bn(pageNumber) }}</option>
            </select>
            <span>/ {{ bn(pageCount) }}</span>
          </label>
          <button type="button" class="min-h-10 rounded-full border border-line bg-surface px-4 text-sm font-semibold text-ink2 transition hover:border-brand disabled:opacity-50" :disabled="currentPage === pageCount" @click="goToPage(currentPage + 1)">পরবর্তী</button>
        </nav>
      </div>
      <div v-else class="nc-empty">
        <i class="fa-solid fa-music text-3xl text-brand" aria-hidden="true"></i>
        <p v-if="tab === 'offline'">এখনো কোনো গান অফলাইনে সংরক্ষণ করা হয়নি। গানের পাশে ডাউনলোড আইকনে চাপুন।</p>
        <p v-else-if="tab === 'loved'">এখনো পছন্দের গান নেই। হৃদয়ে চাপ দিয়ে সংগ্রহ করুন।</p>
        <p v-else>এই অনুসন্ধানে কোনো গান পাওয়া যায়নি।</p>
      </div>
    </AsyncState>

    <div v-if="tab === 'playlists'" class="grid gap-4 md:grid-cols-2">
      <section v-for="panel in playlistPanels" :key="panel.id" class="rounded-2xl border border-line bg-surface p-5">
        <h2 class="text-xl font-bold text-ink">{{ panel.title }}</h2>
        <p class="mt-2 text-sm text-muted">{{ bn(panel.tracks.length) }} টি গান · {{ panel.description }}</p>
        <button type="button" :class="['mt-4', panel.id === 'loved' ? 'nc-btn-primary' : 'nc-btn-secondary']" :disabled="!panel.tracks.length" @click="panel.tracks[0] && play(panel.tracks[0])"><i :class="['fa-solid', panel.icon]" aria-hidden="true"></i> {{ panel.action }}</button>
      </section>
    </div>
  </div>
</template>
