<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import AsyncState from '../components/AsyncState.vue';
import ArticleCard from '../components/ArticleCard.vue';
import { api } from '../api';
import { useAsync } from '../composables/useAsync';
import { useMeta } from '../composables/useMeta';
import { sanitizeHtml } from '../../sanitize';
import { bn, img, toast } from '../../utils';
import type { Article, Comment } from '../types';

const route = useRoute();
const slug = computed(() => decodeURIComponent(String(route.params.slug ?? '')));

const { data, status, error, reload } = useAsync(() => api.article(slug.value), [slug]);

const comments = ref<Comment[]>([]);
const related = ref<Article[]>([]);
const fontSize = ref(100);

const html = computed(() => sanitizeHtml(data.value?.content ?? ''));
const loaded = computed(() => (status.value === 'ready' && Boolean(data.value)));

useMeta(() => ({
  title: data.value?.title ?? '',
  description: data.value?.seoDescription || data.value?.excerpt || '',
  image: data.value?.image || undefined,
  path: data.value?.path ?? route.path,
  type: 'article',
  publishedTime: data.value?.iso,
}));

watch(
  data,
  async (article) => {
    if (!article) return;
    comments.value = await api.comments(article.id).catch(() => []);
    const list = await api.articles({ category: article.category, limit: 4 }).catch(() => null);
    related.value = (list?.items ?? []).filter((item) => item.id !== article.id).slice(0, 3);
  },
  { immediate: true }
);

async function copyLink(): Promise<void> {
  try {
    await navigator.clipboard.writeText(location.href);
    toast('লিংক কপি করা হয়েছে');
  } catch {
    window.prompt('লিংক', location.href);
  }
}

function printPage(): void {
  window.print();
}
</script>

<template>
  <div class="nc-container nc-page">
    <AsyncState :status="status" :error="error" variant="article" @retry="reload">
      <article v-if="loaded && data" class="mx-auto max-w-[78ch]">
        <header class="mb-6 grid gap-3">
          <router-link v-if="data.category" class="nc-chip" :to="`/category/${encodeURIComponent(data.category)}`">{{ data.category }}</router-link>
          <h1 class="text-3xl font-bold leading-tight text-ink sm:text-4xl lg:text-5xl">{{ data.title }}</h1>
          <p v-if="data.subtitle" class="text-base text-muted sm:text-lg">{{ data.subtitle }}</p>
          <div class="flex flex-wrap gap-x-4 gap-y-2 border-y border-line py-3 text-sm text-muted">
            <span><i class="fa-regular fa-user mr-1 text-saffron" aria-hidden="true"></i>{{ data.author || 'নিংশিং চে' }}</span>
            <span><i class="fa-regular fa-calendar mr-1 text-saffron" aria-hidden="true"></i>{{ data.date }}</span>
            <span><i class="fa-regular fa-clock mr-1 text-saffron" aria-hidden="true"></i>{{ bn(data.minutes) }} মিনিট পাঠ</span>
            <span v-if="data.views"><i class="fa-regular fa-eye mr-1 text-saffron" aria-hidden="true"></i>{{ bn(data.views) }}</span>
          </div>
          <div class="flex flex-wrap gap-2">
            <button type="button" class="nc-icon-button" aria-label="লেখা ছোট করুন" @click="fontSize = Math.max(85, fontSize - 10)"><i class="fa-solid fa-minus" aria-hidden="true"></i></button>
            <button type="button" class="nc-icon-button" aria-label="লেখা বড় করুন" @click="fontSize = Math.min(140, fontSize + 10)"><i class="fa-solid fa-plus" aria-hidden="true"></i></button>
            <button type="button" class="nc-icon-button" aria-label="লিংক কপি করুন" @click="copyLink"><i class="fa-solid fa-link" aria-hidden="true"></i></button>
            <button type="button" class="nc-icon-button" aria-label="প্রিন্ট" @click="printPage"><i class="fa-solid fa-print" aria-hidden="true"></i></button>
          </div>
        </header>

        <img v-if="data.image" class="h-auto w-full rounded-2xl object-cover shadow-card" :src="img(data.image, 1200)" :alt="data.title" width="1200" height="630" decoding="async" />

        <div class="article__body mt-6 text-ink2" :style="{ fontSize: `${fontSize}%` }" v-html="html"></div>

        <div v-if="data.tags.length" class="mt-6 flex flex-wrap gap-2">
          <router-link v-for="tag in data.tags" :key="tag" class="nc-chip" :to="`/tag/${encodeURIComponent(tag)}`">#{{ tag }}</router-link>
        </div>
      </article>

      <section v-if="loaded" class="mx-auto mt-10 max-w-[78ch]">
        <h2 class="mb-5 text-2xl font-bold text-ink"><i class="fa-regular fa-comments mr-2 text-brand" aria-hidden="true"></i>মন্তব্য ({{ bn(comments.length) }})</h2>
        <ul v-if="comments.length" class="grid gap-4">
          <li v-for="comment in comments" :key="comment.id" class="flex gap-3 rounded-2xl border border-line bg-surface p-4">
            <span class="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-soft font-bold text-brand">{{ comment.name.slice(0, 1) }}</span>
            <div class="min-w-0">
              <p class="flex flex-wrap items-baseline gap-2 font-bold text-ink">{{ comment.name }} <span class="text-xs font-normal text-muted">{{ comment.date }}</span></p>
              <p class="mt-1 text-sm leading-7 text-ink2">{{ comment.text }}</p>
            </div>
          </li>
        </ul>
        <p v-else class="nc-empty"><i class="fa-regular fa-comment text-2xl" aria-hidden="true"></i><span>এখনো কোনো মন্তব্য নেই।</span></p>
      </section>

      <section v-if="related.length" class="mt-10">
        <h2 class="mb-5 text-2xl font-bold text-ink">একই বিভাগে</h2>
        <div class="nc-grid-cards">
          <ArticleCard v-for="article in related" :key="article.id" :article="article" />
        </div>
      </section>
    </AsyncState>
  </div>
</template>
