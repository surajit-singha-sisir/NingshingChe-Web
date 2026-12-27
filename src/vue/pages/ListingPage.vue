<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AsyncState from '../components/AsyncState.vue';
import ArticleCard from '../components/ArticleCard.vue';
import InlineCarousel from '../components/InlineCarousel.vue';
import { api } from '../api';
import { useAsync } from '../composables/useAsync';
import { useMeta } from '../composables/useMeta';
import { bn } from '../../utils';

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

useMeta(() => ({ title: heading.value, path: route.path, noindex: props.mode === 'search' }));

watch(page, (value) => {
  void router.replace({ query: { ...route.query, page: value > 1 ? String(value) : undefined } });
  void reload();
});
watch([() => props.name, () => props.year], () => { page.value = 1; void reload(); });
</script>

<template>
  <div class="nc-container nc-page">
    <header class="mb-6 grid gap-2">
      <h1 class="nc-heading">{{ heading }}</h1>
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
