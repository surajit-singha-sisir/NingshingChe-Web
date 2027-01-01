<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import ArticleCard from '../components/ArticleCard.vue';
import AsyncState from '../components/AsyncState.vue';
import InlineCarousel from '../components/InlineCarousel.vue';
import { allLoaded, api, mapLoaded } from '../api';
import { useAsync } from '../composables/useAsync';
import { useMeta } from '../composables/useMeta';
import { bn, img } from '../../utils';

const route = useRoute();
const router = useRouter();
const tab = ref(String(route.query.tab || 'categories'));
const term = ref('');
const { data, status, error, reload } = useAsync(() => {
  const tasks = [api.home(), api.authors(), api.articles({ limit: 12 }), api.issues()] as const;
  return mapLoaded(allLoaded(tasks), ([home, authors, popular, issues]) => ({ home, authors, popular: popular.items, issues }));
});
useMeta(() => ({
  title: 'এক্সপ্লোর',
  description: 'বিভাগ, লেখক, বার্ষিক সংখ্যা ও জনপ্রিয় লেখা এক্সপ্লোর করুন।',
  image: data.value?.popular?.[0]?.image || data.value?.home.sliders?.[0]?.image || undefined,
  path: '/explore',
}));
const tabs = [
  { id: 'categories', label: 'বিভাগ', icon: 'fa-layer-group' },
  { id: 'authors', label: 'লেখক', icon: 'fa-users' },
  { id: 'issues', label: 'সংখ্যা', icon: 'fa-calendar-days' },
  { id: 'popular', label: 'জনপ্রিয়', icon: 'fa-chart-simple' },
];
const categories = computed(() => data.value?.home.categories ?? []);
const authors = computed(() => data.value?.authors ?? []);
const issues = computed(() => data.value?.issues ?? []);
const popular = computed(() => [...(data.value?.popular ?? [])].sort((a, b) => b.views - a.views));
watch(() => route.query.tab, (value) => { if (typeof value === 'string') tab.value = value; });
function search(): void { if (term.value.trim()) void router.push({ name: 'search', query: { q: term.value.trim() } }); }
</script>

<template>
  <div class="nc-container nc-page">
    <header class="mb-6 grid gap-3 border-b border-line pb-5">
      <p class="text-xs font-bold uppercase tracking-[0.2em] text-brand">আর্কাইভে খুঁজে নিন</p>
      <h1 class="text-3xl font-extrabold text-ink sm:text-4xl"><i class="fa-solid fa-compass mr-2 text-brand" aria-hidden="true"></i>এক্সপ্লোর</h1>
      <p class="max-w-2xl text-muted">বিভাগ, লেখক, বার্ষিক সংখ্যা আর জনপ্রিয় লেখা—এক জায়গা থেকে।</p>
    </header>
    <form class="mb-6 flex max-w-2xl items-center gap-2 rounded-full border border-line bg-surface px-4 py-2 focus-within:border-brand" role="search" @submit.prevent="search">
      <i class="fa-solid fa-magnifying-glass text-brand" aria-hidden="true"></i><label class="sr-only" for="explore-search">খুঁজুন</label><input id="explore-search" v-model="term" type="search" class="min-w-0 flex-1 bg-transparent py-2 text-ink outline-none" placeholder="লেখা, লেখক বা বিষয়…" /><button type="submit" class="nc-btn-primary min-h-10 px-4 py-1.5">খুঁজুন</button>
    </form>
    <div class="no-scrollbar mb-7 flex gap-2 overflow-x-auto pb-2" role="tablist" aria-label="এক্সপ্লোরের বিভাগ">
      <button v-for="item in tabs" :key="item.id" type="button" role="tab" :aria-selected="tab === item.id" :class="['flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition', tab === item.id ? 'border-brand bg-brand text-accentink' : 'border-line bg-surface text-ink2 hover:border-brand']" @click="tab = item.id"><i :class="['fa-solid', item.icon]" aria-hidden="true"></i>{{ item.label }}</button>
    </div>

    <AsyncState :status="status" :error="error" variant="cards" @retry="reload">
      <section v-if="tab === 'categories'">
        <InlineCarousel :items="categories" label="বিভাগ" :max-slides="3">
          <router-link v-for="category in categories" :key="category.name" :to="`/category/${encodeURIComponent(category.name)}`" class="swiper-slide group flex items-center gap-4 rounded-2xl border border-line bg-surface p-4 transition hover:border-brand hover:bg-soft/40">
            <span class="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-soft text-xl text-brand"><img v-if="category.thumbnail" :src="img(category.thumbnail, 180)" :alt="category.name" class="h-full w-full object-cover" loading="lazy" /><i v-else class="fa-solid fa-layer-group" aria-hidden="true"></i></span>
            <span class="min-w-0 flex-1"><span class="block truncate text-lg font-bold text-ink group-hover:text-brand">{{ category.name }}</span><span class="mt-1 block text-sm text-muted">{{ bn(category.count) }} লেখা</span></span><i class="fa-solid fa-chevron-right text-xs text-muted" aria-hidden="true"></i>
          </router-link>
        </InlineCarousel>
        <p v-if="!categories.length" class="nc-empty">বিভাগ পাওয়া যায়নি।</p>
      </section>

      <section v-else-if="tab === 'authors'">
        <InlineCarousel :items="authors" label="লেখক" :max-slides="5">
          <router-link v-for="author in authors" :key="author.id" :to="`/author/${encodeURIComponent(author.name)}`" class="swiper-slide rounded-2xl border border-line bg-surface p-4 text-center transition hover:border-brand">
            <img v-if="author.image" :src="img(author.image, 180)" :alt="author.name" class="mx-auto h-24 w-24 rounded-full object-cover" loading="lazy" />
            <span v-else class="mx-auto grid h-24 w-24 place-items-center rounded-full bg-soft text-3xl text-brand">{{ author.name.charAt(0) }}</span>
            <h2 class="mt-3 line-clamp-2 font-bold text-ink">{{ author.name }}</h2><p class="mt-1 text-xs text-muted">{{ author.role || `${bn(author.count)} লেখা` }}</p>
          </router-link>
        </InlineCarousel>
        <p v-if="!authors.length" class="nc-empty">লেখকের তালিকা পাওয়া যায়নি।</p>
      </section>

      <section v-else-if="tab === 'issues'">
        <InlineCarousel :items="issues" label="বার্ষিক সংখ্যা" :max-slides="3">
          <router-link v-for="issue in issues" :key="issue.year" :to="`/issues/${issue.year}`" class="swiper-slide group rounded-2xl border border-line bg-surface p-5 transition hover:border-brand">
            <span class="grid h-12 w-12 place-items-center rounded-xl bg-soft text-brand"><i class="fa-solid fa-calendar-days" aria-hidden="true"></i></span>
            <h2 class="mt-4 text-xl font-bold text-ink group-hover:text-brand">{{ issue.label }}</h2><p class="mt-2 text-sm text-muted">{{ bn(issue.count) }} প্রকাশিত লেখা</p><span class="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-brand">সংখ্যা খুলুন <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i></span>
          </router-link>
        </InlineCarousel>
        <p v-if="!issues.length" class="nc-empty">বার্ষিক সংখ্যা পাওয়া যায়নি।</p>
      </section>

      <section v-else>
        <InlineCarousel :items="popular" label="জনপ্রিয় লেখা" :max-slides="3">
          <ArticleCard v-for="article in popular" :key="article.id" :article="article" class="swiper-slide" />
        </InlineCarousel>
        <p v-if="!popular.length" class="nc-empty">জনপ্রিয় লেখা পাওয়া যায়নি।</p>
      </section>
    </AsyncState>
  </div>
</template>
