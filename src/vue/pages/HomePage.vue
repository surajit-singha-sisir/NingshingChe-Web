<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import AsyncState from '../components/AsyncState.vue';
import AdvancedMusicPlayer from '../components/AdvancedMusicPlayer.vue';
import ArticleCard from '../components/ArticleCard.vue';
import ArticleRow from '../components/ArticleRow.vue';
import BookCard from '../components/BookCard.vue';
import CassetteTrackCard from '../components/CassetteTrackCard.vue';
import HeroSlider from '../components/HeroSlider.vue';
import InlineCarousel from '../components/InlineCarousel.vue';
import SectionHead from '../components/SectionHead.vue';
import VideoDialog from '../components/VideoDialog.vue';
import { api } from '../api';
import { useAsync } from '../composables/useAsync';
import { useMeta } from '../composables/useMeta';
import { initializeAuth, useAuth } from '../composables/useAuth';
import { readerApi, type ContributorRpc, type ForumDiscussionRpc } from '../readerApi';
import { initializeMusicPlayer } from '../composables/useMusicPlayer';
import { initializeReaderLibrary, useReaderLibrary } from '../composables/useReaderLibrary';
import { cacheTrack, cachedTrackIds, removeCachedTrack } from '../composables/useMusicOffline';
import { bn, img, toast } from '../../utils';
import type { Book, Track, VideoItem } from '../types';

const { data, status, error, reload } = useAsync(() => api.home());
useMeta(() => ({
  title: 'নিংশিং চে — বিষ্ণুপ্রিয়া মণিপুরি তথ্যকোষ',
  description: data.value?.settings?.site_description || undefined,
  image: data.value?.sliders?.[0]?.image || data.value?.featured?.[0]?.image || undefined,
  path: '/',
}));
const { user } = useAuth();
const library = useReaderLibrary();

const sliders = computed(() => data.value?.sliders ?? []);
const featured = computed(() => data.value?.featured ?? []);
const latest = computed(() => data.value?.latest ?? []);
const latestItems = computed(() => latest.value.slice(0, 5));
const special = computed(() => data.value?.special ?? []);
const categories = computed(() => data.value?.categories ?? []);
const authors = computed(() => data.value?.authors ?? []);
const books = computed(() => data.value?.books ?? []);
const galleries = computed(() => data.value?.galleries ?? []);
const videos = computed(() => data.value?.videos ?? []);
const music = computed(() => data.value?.music ?? []);
const musicItems = computed(() => music.value.slice(0, 6));
const ningshingcheBooks = computed(() => books.value.filter(isNingshingcheBook));
const otherBooks = computed(() => books.value.filter((book) => !isNingshingcheBook(book)));
const forumLatest = ref<ForumDiscussionRpc[]>([]);
const contributors = ref<ContributorRpc[]>([]);
const contributorMonth = ref('');
const readerError = ref('');
const musicError = ref('');
const offlineIds = ref<string[]>([]);
const selectedGallery = ref<number | null>(null);
const selectedVideo = ref<VideoItem | null>(null);

function normalizedBookTitle(value: string): string {
  return value.trim().toLocaleLowerCase('bn')
    .replace(/[০-৯]/g, (digit) => String('০১২৩৪৫৬৭৮৯'.indexOf(digit)))
    .replace(/\s+/g, ' ');
}
function isNingshingcheBook(book: Book): boolean {
  const title = normalizedBookTitle(book.title);
  return title.startsWith('নিংশিং চে') || title.startsWith('নিংশিংচে')
    || title.startsWith('ningshing che') || title.startsWith('ningshingche');
}

function discussionPath(discussion: ForumDiscussionRpc): string { return `/forum/${discussion.id}`; }
function discussionTitle(discussion: ForumDiscussionRpc): string { return discussion.title || 'আলোচনা'; }
function categoryPath(name: string): string { return `/category/${encodeURIComponent(name)}`; }
function categoryImage(name: string): string { return latest.value.find((article) => article.category === name)?.image || ''; }
function authorPath(name: string): string { return `/author/${encodeURIComponent(name)}`; }
function galleryNext(delta: number): void {
  if (!galleries.value.length || selectedGallery.value === null) return;
  selectedGallery.value = (selectedGallery.value + delta + galleries.value.length) % galleries.value.length;
}
function galleryKey(event: KeyboardEvent): void {
  if (selectedGallery.value === null) return;
  if (event.key === 'Escape') selectedGallery.value = null;
  if (event.key === 'ArrowLeft') galleryNext(-1);
  if (event.key === 'ArrowRight') galleryNext(1);
}
onMounted(() => {
  initializeMusicPlayer();
  initializeReaderLibrary();
  offlineIds.value = cachedTrackIds();
  window.addEventListener('keydown', galleryKey);
  void initializeAuth();
});
onBeforeUnmount(() => window.removeEventListener('keydown', galleryKey));

async function loadReaderSections(): Promise<void> {
  readerError.value = '';
  if (!user.value) { forumLatest.value = []; contributors.value = []; return; }
  const [forum, board] = await Promise.allSettled([
    readerApi.forumOverview(5, 'recent'),
    readerApi.contributors(5),
  ]);
  if (forum.status === 'fulfilled') forumLatest.value = forum.value?.latest ?? [];
  if (board.status === 'fulfilled') {
    contributors.value = (board.value?.contributors ?? []).slice(0, 5);
    contributorMonth.value = board.value?.month_key ?? '';
  }
  if (forum.status === 'rejected' && board.status === 'rejected') readerError.value = 'পাঠকের অংশ এখন লোড হচ্ছে না।';
}
watch(user, (value) => {
  if (value) { void loadReaderSections(); void syncLoved(); }
  else { forumLatest.value = []; contributors.value = []; }
}, { immediate: true });

async function loveTrack(track: Track): Promise<void> {
  const next = !library.isLoved(track.id);
  library.setLoved(track.id, next);
  musicError.value = '';
  if (!user.value) return;
  try { await readerApi.toggleMusicLove(track.id, next); }
  catch { musicError.value = 'সার্ভারে পছন্দ সিঙ্ক করা যায়নি; এই ব্রাউজারে সংরক্ষিত আছে।'; }
}
async function downloadTrack(track: Track): Promise<void> {
  musicError.value = '';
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
    musicError.value = cause instanceof Error ? cause.message : 'ডাউনলোড করা যায়নি।';
  }
}
async function syncLoved(): Promise<void> {
  if (!user.value) return;
  try {
    const ids = await readerApi.lovedTracks(user.value.id);
    for (const id of ids) library.setLoved(id, true);
  } catch { musicError.value = 'সার্ভারের পছন্দের তালিকা এখন লোড হচ্ছে না।'; }
}
</script>

<template>
  <div class="nc-container nc-page">
    <AsyncState :status="status" :error="error" variant="home" @retry="reload">
      <HeroSlider v-if="sliders.length" :slides="sliders" />

      <section v-if="user && forumLatest.length" class="mt-8 rounded-2xl border border-line bg-surface p-4 sm:p-5">
        <SectionHead title="সাম্প্রতিক আলোচনা" icon="fa-comments" more="/forum" />
        <InlineCarousel :items="forumLatest" label="সাম্প্রতিক আলোচনা" :max-slides="2">
          <router-link v-for="discussion in forumLatest" :key="discussion.id" :to="discussionPath(discussion)" class="swiper-slide flex min-w-0 gap-3 rounded-xl border border-line p-3 transition hover:border-brand hover:bg-soft/50 sm:gap-4 sm:p-4">
            <div class="h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-soft sm:h-24 sm:w-24">
              <img v-if="discussion.cover_image_url" :src="img(discussion.cover_image_url, 240)" :alt="discussionTitle(discussion)" class="h-full w-full object-cover" loading="lazy" width="96" height="96" />
              <span v-else class="grid h-full place-items-center text-2xl text-brand" aria-hidden="true"><i class="fa-regular fa-comments"></i></span>
            </div>
            <div class="min-w-0 flex-1">
              <p class="flex items-start gap-2 font-bold leading-6 text-ink"><i v-if="discussion.is_official" class="fa-solid fa-circle-check mt-1 shrink-0 text-brand" aria-hidden="true"></i><span>{{ discussionTitle(discussion) }}</span></p>
              <p class="mt-2 line-clamp-2 text-sm leading-6 text-muted">{{ discussion.excerpt }}</p>
              <p class="mt-2 text-xs text-muted">{{ discussion.author_name || 'পাঠক' }} · {{ bn(discussion.replies_count || 0) }} উত্তর</p>
            </div>
          </router-link>
        </InlineCarousel>
      </section>

      <section v-if="categories.length" class="mt-8">
        <SectionHead title="বিভাগ" icon="fa-layer-group" more="/explore?tab=categories" />
        <InlineCarousel :items="categories" label="বিভাগ" :max-slides="6">
          <router-link v-for="category in categories" :key="category.name" :to="categoryPath(category.name)" class="swiper-slide group overflow-hidden rounded-xl border border-line bg-surface transition hover:border-brand">
            <div class="aspect-[16/9] bg-soft">
              <img v-if="categoryImage(category.name)" :src="img(categoryImage(category.name), 300)" alt="" class="h-full w-full object-cover" loading="lazy" />
              <span v-else class="grid h-full place-items-center text-2xl text-brand"><i class="fa-solid fa-layer-group" aria-hidden="true"></i></span>
            </div>
            <div class="p-3"><p class="truncate text-sm font-bold text-ink group-hover:text-brand">{{ category.name }}</p><p class="mt-1 text-xs text-muted">{{ bn(category.count) }} লেখা</p></div>
          </router-link>
        </InlineCarousel>
      </section>

      <section v-if="featured.length" class="mt-8">
        <SectionHead title="ফিচার্ড" icon="fa-star" more="/featured" />
        <InlineCarousel :items="featured" label="ফিচার্ড" :max-slides="3">
          <ArticleCard v-for="article in featured" :key="article.id" :article="article" size="compact" class="swiper-slide" />
        </InlineCarousel>
      </section>

      <section v-if="latest.length" class="mt-8">
        <SectionHead title="সাম্প্রতিক" icon="fa-clock" more="/recent" />
        <InlineCarousel :items="latestItems" label="সাম্প্রতিক" :max-slides="3">
          <ArticleCard v-for="article in latestItems" :key="article.id" :article="article" size="compact" class="swiper-slide" />
        </InlineCarousel>
      </section>
      <p v-else class="nc-empty mt-8">এখনো কোনো প্রবন্ধ প্রকাশিত হয়নি।</p>

      <section v-if="special.length" class="mt-8">
        <SectionHead title="বিশেষ নির্বাচন" icon="fa-bookmark" more="/featured" />
        <InlineCarousel :items="special" label="বিশেষ নির্বাচন" :max-slides="2">
          <ArticleRow v-for="(article, index) in special" :key="article.id" :article="article" :index="index" class="swiper-slide" />
        </InlineCarousel>
      </section>

      <section v-if="galleries.length" class="mt-8">
        <SectionHead title="ছবি ঘর" icon="fa-images" more="/gallery" />
        <InlineCarousel :items="galleries" label="ছবি ঘর" :max-slides="4">
          <button v-for="(item, index) in galleries" :key="item.id" type="button" class="swiper-slide group relative aspect-square overflow-hidden rounded-xl bg-soft text-left" @click="selectedGallery = index">
            <img v-if="item.image" :src="img(item.image, 500)" :alt="item.title" class="h-full w-full object-cover transition duration-300 group-hover:scale-105" loading="lazy" />
            <span class="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-3 pt-8 text-sm font-semibold text-white">{{ item.title }}</span>
          </button>
        </InlineCarousel>
      </section>

      <section v-if="books.length" class="mt-8">
        <SectionHead title="বই ও সাময়িকী" icon="fa-book-open" more="/pdf" />
        <div class="grid gap-6">
          <div v-if="ningshingcheBooks.length" data-book-row="ningshingche">
            <h3 class="mb-3 flex items-center gap-2 text-sm font-bold text-ink"><i class="fa-solid fa-circle-check text-brand" aria-hidden="true"></i>নিংশিং চে</h3>
            <InlineCarousel :items="ningshingcheBooks" label="নিংশিং চে বই" :max-slides="6">
              <BookCard v-for="book in ningshingcheBooks" :key="book.id" :book="book" class="swiper-slide" />
            </InlineCarousel>
          </div>
          <div v-if="otherBooks.length" data-book-row="others">
            <h3 class="mb-3 text-sm font-bold text-ink">অন্যান্য বই ও সাময়িকী</h3>
            <InlineCarousel :items="otherBooks" label="অন্যান্য বই ও সাময়িকী" :max-slides="6">
              <BookCard v-for="book in otherBooks" :key="book.id" :book="book" class="swiper-slide" />
            </InlineCarousel>
          </div>
        </div>
      </section>

      <section v-if="videos.length" class="mt-8">
        <SectionHead title="ভিডিও" icon="fa-circle-play" more="/videos" />
        <InlineCarousel :items="videos" label="ভিডিও" :max-slides="4">
          <button v-for="video in videos" :key="video.id" type="button" class="swiper-slide group overflow-hidden rounded-xl border border-line bg-surface text-left" @click="selectedVideo = video">
            <div class="relative aspect-video bg-black">
              <img v-if="video.thumbnail" :src="img(video.thumbnail, 500)" :alt="video.title" class="h-full w-full object-cover opacity-85" loading="lazy" />
              <span class="absolute inset-0 grid place-items-center text-3xl text-white"><i class="fa-solid fa-circle-play drop-shadow-lg" aria-hidden="true"></i></span>
            </div>
            <p class="line-clamp-2 p-3 text-sm font-bold leading-6 text-ink">{{ video.title }}</p>
          </button>
        </InlineCarousel>
      </section>

      <section v-if="music.length" class="mt-8">
        <AdvancedMusicPlayer />
        <p v-if="musicError" class="mb-6 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{{ musicError }}</p>
        <SectionHead title="সঙ্গীত" icon="fa-music" more="/music" />
        <InlineCarousel :items="musicItems" label="সঙ্গীত" :max-slides="2">
          <CassetteTrackCard v-for="track in musicItems" :key="track.id" :track="track" :tracks="music" :loved="library.isLoved(track.id)" show-download :cached="offlineIds.includes(track.id)" class="swiper-slide" @love="loveTrack" @download="downloadTrack" />
        </InlineCarousel>
      </section>

      <section v-if="user && (contributors.length || readerError)" class="mt-8 rounded-2xl border border-line bg-surface p-4 sm:p-5">
        <SectionHead title="সেরা অবদানকারী" :subtitle="contributorMonth" icon="fa-award" more="/contributors" />
        <InlineCarousel v-if="contributors.length" :items="contributors" label="সেরা অবদানকারী" :max-slides="2">
          <router-link v-for="contributor in contributors" :key="contributor.user_id" :to="`/reader/${contributor.user_id}`" class="swiper-slide flex items-center gap-3 rounded-xl p-3 transition hover:bg-soft">
            <img v-if="contributor.avatar_url" :src="contributor.avatar_url" alt="" class="h-11 w-11 rounded-full object-cover" referrerpolicy="no-referrer" />
            <span v-else class="grid h-11 w-11 place-items-center rounded-full bg-soft font-bold text-brand">{{ (contributor.name || 'প').charAt(0) }}</span>
            <span class="min-w-0 flex-1"><span class="block truncate font-bold text-ink">{{ contributor.name || 'পাঠক' }}</span><span class="text-xs text-muted">{{ bn(contributor.articles || 0) }} লেখা · {{ bn(contributor.songs || 0) }} গান</span></span>
            <span class="rounded-full bg-soft px-3 py-1 text-xs font-bold text-brand">{{ bn(contributor.points || 0) }} পয়েন্ট</span>
          </router-link>
        </InlineCarousel>
        <p v-else class="text-sm text-muted">{{ readerError }}</p>
      </section>

      <section v-if="authors.length" class="mt-8">
        <SectionHead title="লেখক" icon="fa-users" more="/lekhok" />
        <InlineCarousel :items="authors" label="লেখক" :max-slides="6">
          <router-link v-for="author in authors" :key="author.name" :to="authorPath(author.name)" class="swiper-slide rounded-xl border border-line bg-surface p-4 text-center transition hover:border-brand">
            <img v-if="author.image" :src="img(author.image, 180)" :alt="author.name" class="mx-auto h-20 w-20 rounded-full object-cover" loading="lazy" />
            <span v-else class="mx-auto grid h-20 w-20 place-items-center rounded-full bg-soft text-2xl text-brand">{{ author.name.charAt(0) }}</span>
            <p class="mt-3 line-clamp-2 text-sm font-bold text-ink">{{ author.name }}</p><p class="mt-1 text-xs text-muted">{{ bn(author.count) }} লেখা</p>
          </router-link>
        </InlineCarousel>
      </section>
    </AsyncState>

    <div v-if="selectedGallery !== null && galleries[selectedGallery]" class="fixed inset-0 z-[120] grid place-items-center bg-slate-950/90 p-4" role="dialog" aria-modal="true" aria-label="ছবি দেখুন" @click.self="selectedGallery = null">
      <div class="relative max-h-full w-full max-w-5xl">
        <img :src="img(galleries[selectedGallery].image, 1600)" :alt="galleries[selectedGallery].title" class="mx-auto max-h-[75vh] rounded-xl object-contain" />
        <div class="mt-3 flex items-center justify-between gap-3 text-white"><button type="button" class="nc-icon-button border-white/30 bg-white/10 text-white" aria-label="আগের ছবি" @click="galleryNext(-1)"><i class="fa-solid fa-chevron-left" aria-hidden="true"></i></button><div class="text-center"><p class="font-bold">{{ galleries[selectedGallery].title }}</p><p class="text-sm text-white/70">{{ galleries[selectedGallery].description }}</p></div><button type="button" class="nc-icon-button border-white/30 bg-white/10 text-white" aria-label="পরের ছবি" @click="galleryNext(1)"><i class="fa-solid fa-chevron-right" aria-hidden="true"></i></button></div>
        <button type="button" class="absolute right-0 top-0 grid h-10 w-10 place-items-center rounded-full bg-black/50 text-white" aria-label="ছবি বন্ধ করুন" @click="selectedGallery = null"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
      </div>
    </div>
    <VideoDialog v-if="selectedVideo" :video="selectedVideo" @close="selectedVideo = null" />
  </div>
</template>
