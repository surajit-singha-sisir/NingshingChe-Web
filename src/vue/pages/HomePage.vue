<script setup lang="ts">
import { computed } from 'vue';
import AsyncState from '../components/AsyncState.vue';
import ArticleCard from '../components/ArticleCard.vue';
import HeroSlider from '../components/HeroSlider.vue';
import SectionHead from '../components/SectionHead.vue';
import { api } from '../api';
import { useAsync } from '../composables/useAsync';
import { useMeta } from '../composables/useMeta';
import { bn, img } from '../../utils';

const { data, status, error, reload } = useAsync(() => api.home());

useMeta(() => ({
  title: '',
  description: 'ইমার ঠারে বিষ্ণুপ্রিয়া মণিপুরি সাহিত্য, সংস্কৃতি, ইতিহাস চর্চার অনলাইন প্লাটফর্ম নিংশিং চে',
  path: '/',
}));

const latest = computed(() => data.value?.latest ?? []);
const featured = computed(() => data.value?.featured ?? []);
const special = computed(() => data.value?.special ?? []);
const categories = computed(() => data.value?.categories ?? []);
const authors = computed(() => data.value?.authors ?? []);
const books = computed(() => data.value?.books ?? []);
</script>

<template>
  <div class="nc-container nc-page">
    <h1 class="sr-only">নিংশিং চে — বিষ্ণুপ্রিয়া মণিপুরি তথ্যকোষ</h1>
    <AsyncState :status="status" :error="error" variant="home" @retry="reload">
      <HeroSlider v-if="data?.sliders?.length" :slides="data.sliders" />

      <section v-if="categories.length" class="nc-section" aria-labelledby="category-heading">
        <div class="mb-4 flex items-center justify-between gap-3">
          <h2 id="category-heading" class="text-lg font-bold text-ink sm:text-xl">বিষয় অনুযায়ী খুঁজুন</h2>
          <span class="text-xs text-muted">আপনার পছন্দের লেখা বেছে নিন</span>
        </div>
        <div class="flex gap-2 overflow-x-auto pb-2 sm:flex-wrap sm:overflow-visible">
          <router-link v-for="category in categories.slice(0, 12)" :key="category.slug || category.name" class="nc-chip shrink-0" :to="`/category/${encodeURIComponent(category.name)}`">
            {{ category.name }} <span class="rounded-full bg-surface px-2 py-0.5 text-[10px] text-muted">{{ bn(category.count) }}</span>
          </router-link>
        </div>
      </section>

      <section class="nc-section">
        <SectionHead title="সাম্প্রতিক লেখা" icon="fa-newspaper" more="/recent" />
        <div class="nc-grid-cards">
          <ArticleCard v-for="article in latest.slice(0, 6)" :key="article.id" :article="article" />
        </div>
      </section>

      <section v-if="featured.length" class="nc-section">
        <SectionHead title="ফিচার্ড লেখা" icon="fa-star" more="/featured" />
        <div class="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
          <ArticleCard v-for="(article, index) in featured.slice(0, 3)" :key="article.id" :article="article" :size="index === 0 ? 'wide' : 'default'" />
        </div>
      </section>

      <section v-if="special.length" class="nc-section">
        <SectionHead title="বিশেষ নিবন্ধ" icon="fa-bookmark" />
        <div class="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
          <ArticleCard v-for="article in special.slice(0, 4)" :key="article.id" :article="article" size="compact" />
        </div>
      </section>

      <section v-if="authors.length" class="nc-section">
        <SectionHead title="আমাদের লেখক" icon="fa-users" more="/lekhok" />
        <div class="nc-grid-authors">
          <router-link v-for="author in authors.slice(0, 8)" :key="author.name" class="group flex h-full flex-col items-center rounded-2xl border border-line bg-surface p-4 text-center shadow-card transition hover:-translate-y-1 hover:border-brand hover:shadow-lift" :to="`/author/${encodeURIComponent(author.name)}`">
            <span class="grid h-16 w-16 place-items-center overflow-hidden rounded-full ring-2 ring-gold ring-offset-2 ring-offset-surface sm:h-20 sm:w-20">
              <img v-if="author.image" class="h-full w-full object-cover" :src="img(author.image, 200)" :alt="author.name" loading="lazy" width="96" height="96" />
              <span v-else class="text-xl font-bold text-brand">{{ author.name.slice(0, 1) }}</span>
            </span>
            <span class="mt-3 line-clamp-2 text-sm font-bold text-ink transition group-hover:text-link">{{ author.name }}</span>
            <span class="mt-1 text-xs text-muted">{{ bn(author.count) }} টি লেখা</span>
          </router-link>
        </div>
      </section>

      <section v-if="books.length" class="nc-section">
        <SectionHead title="বই ও প্রকাশনা" icon="fa-book" more="/pdf" />
        <div class="nc-grid-books">
          <article v-for="book in books.slice(0, 6)" :key="book.id" class="flex h-full flex-col">
            <router-link class="group relative block aspect-[3/4] overflow-hidden rounded-l-md rounded-r-xl border-l-4 border-brand bg-soft shadow-lift" :to="`/read_pdf/${book.id}`" tabindex="-1" aria-hidden="true">
              <img v-if="book.cover" class="h-full w-full object-cover transition duration-300 group-hover:scale-105" :src="img(book.cover, 420)" :alt="book.title" loading="lazy" width="300" height="400" />
              <span v-else class="flex h-full items-center justify-center text-3xl text-muted"><i class="fa-solid fa-book" aria-hidden="true"></i></span>
            </router-link>
            <h3 class="mt-3 line-clamp-2 text-sm font-bold text-ink sm:text-base"><router-link class="transition hover:text-link" :to="`/read_pdf/${book.id}`">{{ book.title }}</router-link></h3>
            <p v-if="book.published" class="mt-1 text-xs text-muted">{{ book.published }}</p>
            <router-link class="mt-auto inline-flex items-center gap-1 pt-3 text-sm font-semibold text-link transition hover:underline" :to="`/read_pdf/${book.id}`">পড়ুন <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i></router-link>
          </article>
        </div>
      </section>

      <section class="nc-section">
        <div class="flex flex-col gap-6 rounded-3xl bg-gradient-to-br from-[#7a1526] via-[#8f2d25] to-[#c26a22] p-6 text-white shadow-lift sm:p-8 lg:flex-row lg:items-center lg:justify-between">
          <div class="max-w-2xl">
            <h2 class="text-2xl font-bold sm:text-3xl">সঙ্গীত আর আলোচনা</h2>
            <p class="mt-2 text-sm leading-7 text-white/80 sm:text-base">বিষ্ণুপ্রিয়া মণিপুরি গান শুনুন, ফোরামে আলোচনায় যোগ দিন — দুটোই এক জায়গায়।</p>
          </div>
          <div class="flex flex-wrap gap-3">
            <router-link class="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-[#7a1526] transition hover:bg-[#fbe9d3]" to="/music"><i class="fa-solid fa-music" aria-hidden="true"></i> সঙ্গীত</router-link>
            <router-link class="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-white/40 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/10" to="/forum"><i class="fa-solid fa-comments" aria-hidden="true"></i> ফোরাম</router-link>
          </div>
        </div>
      </section>
    </AsyncState>
  </div>
</template>
