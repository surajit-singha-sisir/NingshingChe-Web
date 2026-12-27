<script setup lang="ts">
import { computed, ref } from 'vue';
import AsyncState from '../components/AsyncState.vue';
import InlineCarousel from '../components/InlineCarousel.vue';
import VideoDialog from '../components/VideoDialog.vue';
import { api } from '../api';
import { useAsync } from '../composables/useAsync';
import { useMeta } from '../composables/useMeta';
import { bn, img } from '../../utils';
import type { VideoItem } from '../types';

const { data, status, error, reload } = useAsync(() => api.videos());
useMeta(() => ({
  title: 'ভিডিও আর্কাইভ',
  description: 'নিংশিং চে-র ভিডিও ও শিক্ষা আর্কাইভ।',
  image: data.value?.[0]?.thumbnail || undefined,
  path: '/videos',
}));
const videos = computed(() => data.value ?? []);
const selected = ref<VideoItem | null>(null);
</script>

<template>
  <div class="nc-container nc-page">
    <header class="mb-6 border-b border-line pb-5"><p class="text-xs font-bold uppercase tracking-[0.2em] text-brand">দেখুন ও শিখুন</p><h1 class="mt-2 text-3xl font-extrabold text-ink sm:text-4xl"><i class="fa-solid fa-circle-play mr-2 text-brand" aria-hidden="true"></i>ভিডিও আর্কাইভ</h1><p class="mt-2 text-muted">{{ bn(videos.length) }} টি ভিডিও · মূল প্ল্যাটফর্মে অথবা ইন-অ্যাপ প্লেয়ার</p></header>
    <AsyncState :status="status" :error="error" variant="cards" @retry="reload">
      <InlineCarousel v-if="videos.length" :items="videos" label="ভিডিও আর্কাইভ" :max-slides="3">
        <article v-for="video in videos" :key="video.id" class="swiper-slide overflow-hidden rounded-2xl border border-line bg-surface">
          <button type="button" class="relative block aspect-video w-full bg-black text-left" :aria-label="`${video.title} দেখুন`" @click="selected = video"><img v-if="video.thumbnail" :src="img(video.thumbnail, 700)" :alt="video.title" class="h-full w-full object-cover opacity-85 transition group-hover:opacity-100" loading="lazy" /><span class="absolute inset-0 grid place-items-center text-4xl text-white"><i class="fa-solid fa-circle-play drop-shadow-lg" aria-hidden="true"></i></span></button>
          <div class="p-4"><p class="text-xs font-bold text-brand">{{ video.platform || 'ভিডিও' }}</p><h2 class="mt-1 line-clamp-2 text-lg font-bold leading-7 text-ink">{{ video.title }}</h2><p class="mt-2 line-clamp-3 text-sm leading-6 text-muted">{{ video.description }}</p><div class="mt-4 flex flex-wrap gap-2"><button type="button" class="nc-btn-primary min-h-10 px-4 py-1.5" @click="selected = video"><i class="fa-solid fa-play" aria-hidden="true"></i> দেখুন</button><a :href="video.url" target="_blank" rel="noopener noreferrer" class="nc-btn-secondary min-h-10 px-4 py-1.5"><i class="fa-solid fa-up-right-from-square" aria-hidden="true"></i> মূল লিংক</a></div></div>
        </article>
      </InlineCarousel>
      <p v-else class="nc-empty">এখনো কোনো ভিডিও যুক্ত হয়নি।</p>
    </AsyncState>
    <VideoDialog v-if="selected" :video="selected" @close="selected = null" />
  </div>
</template>
