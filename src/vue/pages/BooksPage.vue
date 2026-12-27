<script setup lang="ts">
import { computed, ref } from 'vue';
import AsyncState from '../components/AsyncState.vue';
import BookCard from '../components/BookCard.vue';
import InlineCarousel from '../components/InlineCarousel.vue';
import { api } from '../api';
import { useAsync } from '../composables/useAsync';
import { useMeta } from '../composables/useMeta';
import { bn } from '../../utils';

const { data, status, error, reload } = useAsync(() => api.books());
useMeta(() => ({
  title: 'বই ও প্রকাশনা',
  description: 'নিংশিং চে-র বই, সাময়িকী ও পিডিএফ প্রকাশনা।',
  image: data.value?.[0]?.cover || undefined,
  path: '/pdf',
}));
const query = ref('');
const books = computed(() => (data.value ?? []).filter((book) => !query.value.trim() || `${book.title} ${book.author} ${book.category}`.toLocaleLowerCase('bn').includes(query.value.trim().toLocaleLowerCase('bn'))));
</script>

<template>
  <div class="nc-container nc-page">
    <header class="mb-6 border-b border-line pb-5"><p class="text-xs font-bold uppercase tracking-[0.2em] text-brand">পাঠ ও ডাউনলোড</p><h1 class="mt-2 text-3xl font-extrabold text-ink sm:text-4xl"><i class="fa-solid fa-book-open mr-2 text-brand" aria-hidden="true"></i>বই ও সাময়িকী</h1><p class="mt-2 text-muted">{{ data ? `${bn(data.length)} টি প্রকাশনা` : 'বিষ্ণুপ্রিয়া মণিপুরি বইপত্র' }}</p></header>
    <label class="mb-6 flex max-w-xl items-center gap-2 rounded-full border border-line bg-surface px-4 py-2 text-muted focus-within:border-brand"><i class="fa-solid fa-magnifying-glass text-xs" aria-hidden="true"></i><span class="sr-only">বই খুঁজুন</span><input v-model="query" type="search" class="min-w-0 flex-1 bg-transparent py-2 text-ink outline-none" placeholder="বই, লেখক বা বিভাগ খুঁজুন…" /></label>
    <AsyncState :status="status" :error="error" variant="books" @retry="reload">
      <InlineCarousel v-if="books.length" :items="books" label="বই ও সাময়িকী" :max-slides="6">
        <BookCard v-for="book in books" :key="book.id" :book="book" class="swiper-slide" />
      </InlineCarousel>
      <p v-else class="nc-empty">এই অনুসন্ধানে বই পাওয়া যায়নি।</p>
    </AsyncState>
  </div>
</template>
