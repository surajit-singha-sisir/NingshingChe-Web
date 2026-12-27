<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import AsyncState from '../components/AsyncState.vue';
import { api } from '../api';
import { useAsync } from '../composables/useAsync';
import { useMeta } from '../composables/useMeta';

const route = useRoute();
const id = computed(() => String(route.params.id ?? ''));
const { data, status, error, reload } = useAsync(async () => {
  const books = await api.books();
  return books.find((book) => book.id === id.value) ?? null;
}, [id]);

const book = computed(() => data.value);
useMeta(() => ({ title: book.value?.title ?? 'বই', path: route.path }));
</script>

<template>
  <div class="nc-container nc-page">
    <router-link class="mb-5 inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-link transition hover:underline" to="/pdf"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> সব বই</router-link>

    <AsyncState :status="status" :error="error" variant="reader" @retry="reload">
      <template v-if="book">
        <header class="mb-6 grid gap-3">
          <h1 class="nc-heading">{{ book.title }}</h1>
          <p v-if="book.author" class="nc-subheading">{{ book.author }}</p>
          <div class="flex flex-wrap gap-3">
            <a v-if="book.file" class="nc-btn-primary" :href="book.file" target="_blank" rel="noopener noreferrer"><i class="fa-solid fa-download" aria-hidden="true"></i> ডাউনলোড</a>
            <a v-if="book.file" class="nc-btn-secondary" :href="book.file" target="_blank" rel="noopener noreferrer"><i class="fa-solid fa-up-right-from-square" aria-hidden="true"></i> নতুন ট্যাবে</a>
          </div>
        </header>

        <div v-if="book.file" class="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
          <iframe class="h-[70vh] min-h-[480px] w-full border-0" :src="book.file" :title="book.title" loading="lazy"></iframe>
        </div>
        <p v-else class="nc-empty"><i class="fa-solid fa-file-pdf text-2xl" aria-hidden="true"></i> এই বইয়ের ফাইল এখনো যুক্ত হয়নি।</p>
      </template>
      <p v-else class="nc-empty"><i class="fa-regular fa-circle-question text-2xl" aria-hidden="true"></i> এই বইটি পাওয়া যায়নি।</p>
    </AsyncState>
  </div>
</template>
