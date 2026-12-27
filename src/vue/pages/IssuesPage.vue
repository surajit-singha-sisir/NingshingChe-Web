<script setup lang="ts">
import { computed } from 'vue';
import AsyncState from '../components/AsyncState.vue';
import InlineCarousel from '../components/InlineCarousel.vue';
import { api } from '../api';
import { useAsync } from '../composables/useAsync';
import { useMeta } from '../composables/useMeta';
import { bn } from '../../utils';

const { data, status, error, reload } = useAsync(() => api.issues());
useMeta(() => ({
  title: 'বার্ষিক সংখ্যা',
  description: 'নিংশিং চে-র প্রকাশিত বার্ষিক সংখ্যাগুলোর লেখা।',
  path: '/issues',
}));
const issues = computed(() => data.value ?? []);
</script>

<template>
  <div class="nc-container nc-page">
    <header class="mb-6 border-b border-line pb-5"><p class="text-xs font-bold uppercase tracking-[0.2em] text-brand">প্রকাশনার আর্কাইভ</p><h1 class="mt-2 text-3xl font-extrabold text-ink sm:text-4xl"><i class="fa-solid fa-calendar-days mr-2 text-brand" aria-hidden="true"></i>বার্ষিক সংখ্যা</h1><p class="mt-2 text-muted">নিংশিং চে-র প্রকাশিত সংখ্যাগুলোর লেখা এক জায়গায়</p></header>
    <AsyncState :status="status" :error="error" variant="cards" @retry="reload">
      <InlineCarousel v-if="issues.length" :items="issues" label="বার্ষিক সংখ্যা" :max-slides="3">
        <router-link v-for="issue in issues" :key="issue.year" :to="`/issues/${issue.year}`" class="swiper-slide group rounded-2xl border border-line bg-surface p-5 transition hover:border-brand hover:bg-soft/40"><div class="flex items-start justify-between"><span class="grid h-12 w-12 place-items-center rounded-xl bg-soft text-brand"><i class="fa-solid fa-book-open" aria-hidden="true"></i></span><span class="rounded-full bg-soft px-3 py-1 text-xs font-bold text-brand">{{ bn(issue.count) }} লেখা</span></div><h2 class="mt-5 text-xl font-bold text-ink group-hover:text-brand">{{ issue.label }}</h2><p class="mt-2 text-sm text-muted">বার্ষিক সংকলন খুলুন</p><span class="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-brand">পড়া শুরু করুন <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i></span></router-link>
      </InlineCarousel>
      <p v-else class="nc-empty">বার্ষিক সংখ্যা পাওয়া যায়নি।</p>
    </AsyncState>
  </div>
</template>
