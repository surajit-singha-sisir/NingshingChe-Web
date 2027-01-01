<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AsyncState from '../components/AsyncState.vue';
import ArticleCard from '../components/ArticleCard.vue';
import AuthorProfileCard from '../components/AuthorProfileCard.vue';
import InlineCarousel from '../components/InlineCarousel.vue';
import { api } from '../api';
import { useAsync } from '../composables/useAsync';
import { useMeta } from '../composables/useMeta';
import { bn, img } from '../../utils';
import type { AuthorProfile } from '../types';

const props = defineProps<{ mode: 'recent' | 'featured' | 'category' | 'tag' | 'author' | 'search' | 'issue'; name?: string; year?: number }>();
const route = useRoute();
const router = useRouter();
const page = ref(Number(route.query.page) || 1);

const titles: Record<string, string> = {
  recent: 'সাম্প্রতিক লেখা',
  featured: 'ফিচার্ড লেখা',
  category: 'বিভাগ',
  tag: 'ট্যাগ',
  author: 'লেখক',
  search: 'খোঁজার ফল',
  issue: 'বার্ষিক সংখ্যা',
};
const descriptions: Record<string, string> = {
  recent: 'নিংশিং চে-র সাম্প্রতিক লেখা।',
  featured: 'নিংশিং চে-র নির্বাচিত লেখা।',
  category: 'বিভাগের লেখা।',
  tag: 'ট্যাগের লেখা।',
  author: 'লেখকের লেখা।',
  search: 'খোঁজার ফলাফল।',
  issue: 'বার্ষিক সংখ্যার লেখা।',
};

const heading = computed(() => {
  const base = titles[props.mode] ?? 'লেখা';
  return props.mode === 'issue' && props.year ? `${base} · ${props.year}` : props.name ? `${base} · ${props.name}` : base;
});

const params = computed(() => ({
  page: page.value,
  limit: 12,
  ...(props.mode === 'category' ? { category: props.name } : {}),
  ...(props.mode === 'tag' ? { tag: String(props.name ?? '').replace(/_/g, ' ') } : {}),
  ...(props.mode === 'author' ? { author: props.name } : {}),
  ...(props.mode === 'search' ? { q: props.name } : {}),
  ...(props.mode === 'issue' && props.year ? { year: props.year } : {}),
}));

const { data, status, error, reload } = useAsync(
  () => (props.mode === 'search' && !props.name
    ? Promise.resolve({ items: [], total: 0, page: 1, pages: 1 })
    : api.articles(params.value)),
  [params]
);

const isAuthor = computed(() => props.mode === 'author');
const authorName = computed(() => props.name ?? '');
const { data: authorData } = useAsync(
  () => (isAuthor.value ? api.authors() : Promise.resolve([])),
  [isAuthor, authorName]
);
const authorProfile = computed<AuthorProfile | null>(() => {
  if (!isAuthor.value) return null;
  const name = authorName.value.normalize('NFC').trim();
  const found = authorData.value?.find((author) => author.name.normalize('NFC').trim() === name);
  if (found) return found;
  const first = data.value?.items?.[0];
  if (!first?.author) return null;
  return {
    id: '', name: first.author, role: '', image: first.authorImage || '', bio: '',
    verified: false, location: '', count: data.value?.total ?? 0,
  };
});

const categoryThumbnail = computed(() => props.mode === 'category' ? data.value?.category?.thumbnail || '' : '');

const description = computed(() => {
  const first = data.value?.items?.[0];
  if (props.mode === 'category' && props.name) return `${props.name} — নিংশিং চে-র লেখা।`;
  if (props.mode === 'tag' && props.name) return `${props.name} — নিংশিং চে-র লেখা।`;
  if (props.mode === 'author' && props.name) return `${props.name} — নিংশিং চে-র লেখা।`;
  if (props.mode === 'issue' && props.year) return `${props.year} সালের বার্ষিক সংখ্যার লেখা।`;
  return first?.excerpt || descriptions[props.mode];
});

useMeta(() => ({
  title: heading.value,
  description: description.value,
  image: props.mode === 'author'
    ? data.value?.items?.[0]?.authorImage || data.value?.items?.[0]?.image || undefined
    : props.mode === 'category'
      ? categoryThumbnail.value || undefined
      : data.value?.items?.[0]?.image || undefined,
  path: route.path,
  noindex: props.mode === 'search',
}));

watch(page, (value) => {
  void router.replace({ query: { ...route.query, page: value > 1 ? String(value) : undefined } });
  void reload();
});
watch([() => props.name, () => props.year], () => { page.value = 1; void reload(); });
</script>

<template>
  <div class="nc-container nc-page">
    <AuthorProfileCard v-if="authorProfile" :author="authorProfile" class="mb-8" />
    <div v-if="props.mode === 'category'" class="mb-6 overflow-hidden rounded-2xl border border-line bg-soft">
      <img v-if="categoryThumbnail" :src="img(categoryThumbnail, 1200)" :alt="props.name || 'Category'" class="h-40 w-full object-cover sm:h-56" width="1200" height="630" decoding="async" />
      <div v-else class="grid h-32 place-items-center text-4xl text-brand sm:h-40" aria-label="Category has no thumbnail"><i class="fa-solid fa-layer-group" aria-hidden="true"></i></div>
    </div>
    <header class="mb-6 grid gap-2">
      <h1 v-if="!authorProfile" class="nc-heading">{{ heading }}</h1>
      <h2 v-else class="nc-heading">লেখকের লেখা</h2>
      <p v-if="data" class="nc-subheading">{{ bn(data.total) }} টি লেখা</p>
    </header>

    <AsyncState :status="status" :error="error" variant="cards" @retry="reload">
      <InlineCarousel v-if="data?.items?.length" :items="data.items" label="লেখা" :max-slides="3">
        <ArticleCard v-for="article in data.items" :key="article.id" :article="article" class="swiper-slide" />
      </InlineCarousel>
      <p v-else class="nc-empty"><i class="fa-regular fa-folder-open text-2xl" aria-hidden="true"></i><span>এখানে এখনো কিছু নেই।</span></p>

      <nav v-if="data && data.pages > 1" class="mt-8 flex flex-wrap items-center justify-center gap-3" aria-label="পৃষ্ঠা">
        <button type="button" class="nc-btn-secondary disabled:pointer-events-none disabled:opacity-50" :disabled="page <= 1" @click="page = Math.max(1, page - 1)">
          <i class="fa-solid fa-chevron-left" aria-hidden="true"></i> আগের
        </button>
        <span class="text-sm text-muted">পৃষ্ঠা {{ bn(page) }} / {{ bn(data.pages) }}</span>
        <button type="button" class="nc-btn-secondary disabled:pointer-events-none disabled:opacity-50" :disabled="page >= data.pages" @click="page = Math.min(data.pages, page + 1)">
          পরের <i class="fa-solid fa-chevron-right" aria-hidden="true"></i>
        </button>
      </nav>
    </AsyncState>
  </div>
</template>
