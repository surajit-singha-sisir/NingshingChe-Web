<script setup lang="ts">
import AsyncState from '../components/AsyncState.vue';
import { api } from '../api';
import { useAsync } from '../composables/useAsync';
import { useMeta } from '../composables/useMeta';
import { bn, img } from '../../utils';

const { data, status, error, reload } = useAsync(() => api.books());
useMeta(() => ({ title: 'বই ও প্রকাশনা', path: '/pdf' }));
</script>

<template>
  <div class="nc-container nc-page">
    <header class="mb-6 grid gap-2">
      <h1 class="nc-heading"><i class="fa-solid fa-book mr-2 text-brand" aria-hidden="true"></i>বই ও প্রকাশনা</h1>
      <p class="nc-subheading">{{ data ? `${bn(data.length)} টি বই` : 'বিষ্ণুপ্রিয়া মণিপুরি বইপত্র' }}</p>
    </header>

    <AsyncState :status="status" :error="error" variant="books" @retry="reload">
      <div class="nc-grid-books">
        <article v-for="book in data ?? []" :key="book.id" class="group flex h-full flex-col rounded-2xl border border-line bg-surface p-3 shadow-card transition hover:-translate-y-1 hover:shadow-lift">
          <router-link class="relative block aspect-[3/4] overflow-hidden rounded-l-md rounded-r-lg border-l-4 border-brand bg-soft" :to="`/read_pdf/${book.id}`" tabindex="-1" aria-hidden="true">
            <img v-if="book.cover" class="h-full w-full object-cover transition duration-300 group-hover:scale-105" :src="img(book.cover, 420)" :alt="book.title" loading="lazy" width="300" height="400" />
            <span v-else class="flex h-full items-center justify-center text-3xl text-muted"><i class="fa-solid fa-book" aria-hidden="true"></i></span>
          </router-link>
          <h2 class="mt-3 line-clamp-2 text-sm font-bold text-ink sm:text-base"><router-link class="transition hover:text-link" :to="`/read_pdf/${book.id}`">{{ book.title }}</router-link></h2>
          <p v-if="book.author" class="mt-1 text-xs text-muted">{{ book.author }}</p>
          <p v-if="book.published" class="mt-1 text-xs text-muted">{{ book.published }}</p>
          <router-link class="nc-btn-secondary mt-4 w-full" :to="`/read_pdf/${book.id}`">
            <i class="fa-solid fa-book-open" aria-hidden="true"></i> পড়ুন
          </router-link>
        </article>
      </div>
    </AsyncState>
  </div>
</template>
