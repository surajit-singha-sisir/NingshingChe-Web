<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import ArticleCard from '../components/ArticleCard.vue';
import AsyncState from '../components/AsyncState.vue';
import InlineCarousel from '../components/InlineCarousel.vue';
import { allLoaded, api, mapLoaded, resolvedLoaded } from '../api';
import { useAsync } from '../composables/useAsync';
import { useMeta } from '../composables/useMeta';
import { bn } from '../../utils';
import type { Article, Discussion, Track } from '../types';

const route = useRoute();
const router = useRouter();
const q = computed(() => String(route.query.q || '').trim());
const term = ref(q.value);
const { data, status, error, reload } = useAsync(() => {
  if (!q.value) return resolvedLoaded<{ articles: Article[]; music: Track[]; forum: Discussion[] }>({ articles: [], music: [], forum: [] });
  const tasks = [api.articles({ q: q.value, limit: 20 }), api.music(200), api.forum()] as const;
  return mapLoaded(allLoaded(tasks), ([articles, music, forum]) => {
    const needle = q.value.toLocaleLowerCase('bn');
    return {
      articles: articles.items,
      music: music.filter((track) => [track.title, track.artist, track.album, track.genre, track.lyrics].some((value) => value?.toLocaleLowerCase('bn').includes(needle))),
      forum: forum.discussions.filter((topic) => [topic.title, topic.excerpt, topic.author].some((value) => value?.toLocaleLowerCase('bn').includes(needle))),
    };
  });
}, [q]);
useMeta(() => ({ title: q.value ? `${q.value} — খুঁজুন` : 'খুঁজুন', path: '/search', noindex: true }));
const articles = computed(() => data.value?.articles ?? []);
const music = computed(() => data.value?.music ?? []);
const forum = computed(() => data.value?.forum ?? []);
const total = computed(() => articles.value.length + music.value.length + forum.value.length);
watch(q, (value) => { term.value = value; });
function search(): void { void router.push({ name: 'search', query: term.value.trim() ? { q: term.value.trim() } : {} }); }
</script>

<template>
  <div class="nc-container nc-page">
    <header class="mb-6 border-b border-line pb-5"><p class="text-xs font-bold uppercase tracking-[0.2em] text-brand">এক জায়গায় খুঁজুন</p><h1 class="mt-2 text-3xl font-extrabold text-ink sm:text-4xl"><i class="fa-solid fa-magnifying-glass mr-2 text-brand" aria-hidden="true"></i>সার্চ</h1></header>
    <form class="mb-8 flex max-w-3xl items-center gap-2 rounded-full border border-line bg-surface px-4 py-2 focus-within:border-brand" role="search" @submit.prevent="search">
      <i class="fa-solid fa-magnifying-glass text-brand" aria-hidden="true"></i><label class="sr-only" for="unified-search">খুঁজুন</label><input id="unified-search" v-model="term" type="search" class="min-w-0 flex-1 bg-transparent py-2 text-lg text-ink outline-none" placeholder="লেখা, গান বা আলোচনা…" /><button type="submit" class="nc-btn-primary">খুঁজুন</button>
    </form>

    <AsyncState :status="status" :error="error" variant="cards" @retry="reload">
      <template v-if="q">
        <div class="mb-6 flex flex-wrap items-center justify-between gap-3"><h2 class="text-2xl font-bold text-ink">“{{ q }}” — {{ bn(total) }} ফলাফল</h2><router-link to="/explore" class="text-sm font-semibold text-brand">এক্সপ্লোর দেখুন</router-link></div>
        <section v-if="articles.length" class="mb-10"><h2 class="mb-4 border-b border-line pb-3 text-xl font-bold text-ink"><i class="fa-regular fa-newspaper mr-2 text-brand" aria-hidden="true"></i>লেখা ({{ bn(articles.length) }})</h2><InlineCarousel :items="articles" label="লেখা" :max-slides="3"><ArticleCard v-for="article in articles" :key="article.id" :article="article" class="swiper-slide" /></InlineCarousel></section>
        <section v-if="music.length" class="mb-10"><h2 class="mb-4 border-b border-line pb-3 text-xl font-bold text-ink"><i class="fa-solid fa-music mr-2 text-brand" aria-hidden="true"></i>সঙ্গীত ({{ bn(music.length) }})</h2><InlineCarousel :items="music" label="সঙ্গীত" :max-slides="2"><div v-for="track in music" :key="track.id" class="swiper-slide rounded-xl border border-line bg-surface p-4"><router-link :to="`/music?track=${track.id}`" class="flex items-center gap-3"><span class="grid h-12 w-12 place-items-center rounded-xl bg-soft text-brand"><i class="fa-solid fa-play" aria-hidden="true"></i></span><span><span class="block font-bold text-ink">{{ track.title }}</span><span class="mt-1 block text-sm text-muted">{{ track.artist || 'অজানা শিল্পী' }}</span></span></router-link></div></InlineCarousel></section>
        <section v-if="forum.length" class="mb-10"><h2 class="mb-4 border-b border-line pb-3 text-xl font-bold text-ink"><i class="fa-regular fa-comments mr-2 text-brand" aria-hidden="true"></i>আলোচনা ({{ bn(forum.length) }})</h2><InlineCarousel :items="forum" label="আলোচনা" :max-slides="2"><article v-for="topic in forum" :key="topic.id" class="swiper-slide rounded-xl border border-line bg-surface p-4"><router-link :to="`/forum/${topic.id}`" class="text-lg font-bold text-ink hover:text-brand">{{ topic.title }}</router-link><p class="mt-2 line-clamp-2 text-sm text-muted">{{ topic.excerpt }}</p><p class="mt-2 text-xs text-muted">{{ topic.author }} · {{ bn(topic.replies) }} উত্তর</p></article></InlineCarousel></section>
        <p v-if="!total" class="nc-empty min-h-64"><i class="fa-solid fa-magnifying-glass text-3xl text-brand" aria-hidden="true"></i><span>কোনো ফলাফল পাওয়া যায়নি। অন্য শব্দ দিয়ে চেষ্টা করুন।</span></p>
      </template>
      <div v-else class="grid gap-4 sm:grid-cols-3"><router-link to="/explore?tab=categories" class="rounded-2xl border border-line bg-surface p-5 transition hover:border-brand"><i class="fa-solid fa-layer-group text-2xl text-brand" aria-hidden="true"></i><h2 class="mt-3 text-lg font-bold text-ink">বিভাগ ব্রাউজ</h2><p class="mt-2 text-sm text-muted">আর্কাইভের বিষয় অনুযায়ী খুঁজুন।</p></router-link><router-link to="/explore?tab=authors" class="rounded-2xl border border-line bg-surface p-5 transition hover:border-brand"><i class="fa-solid fa-users text-2xl text-brand" aria-hidden="true"></i><h2 class="mt-3 text-lg font-bold text-ink">লেখক খুঁজুন</h2><p class="mt-2 text-sm text-muted">লেখকের নামের তালিকা দেখুন।</p></router-link><router-link to="/explore?tab=issues" class="rounded-2xl border border-line bg-surface p-5 transition hover:border-brand"><i class="fa-solid fa-calendar-days text-2xl text-brand" aria-hidden="true"></i><h2 class="mt-3 text-lg font-bold text-ink">বার্ষিক সংখ্যা</h2><p class="mt-2 text-sm text-muted">পুরোনো সংখ্যার লেখা ব্রাউজ করুন।</p></router-link></div>
    </AsyncState>
  </div>
</template>
