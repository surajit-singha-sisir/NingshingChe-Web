<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import AsyncState from '../components/AsyncState.vue';
import PdfFlipbook from '../components/PdfFlipbook.vue';
import { api, mapLoaded } from '../api';
import { useAsync } from '../composables/useAsync';
import { useMeta } from '../composables/useMeta';
import { initializeReaderLibrary, useReaderLibrary } from '../composables/useReaderLibrary';
import { bn, toast } from '../../utils';

const route = useRoute();
const id = computed(() => String(route.params.id ?? ''));
const { data, status, error, reload } = useAsync(() => mapLoaded(api.books(), (books) => books.find((book) => book.id === id.value) ?? null), [id]);
const book = computed(() => data.value);
const library = useReaderLibrary();
const saved = computed(() => book.value ? library.isSaved('book', book.value.id) : false);
useMeta(() => ({
  title: book.value?.title ?? 'বই',
  description: book.value?.description || undefined,
  image: book.value?.cover || undefined,
  path: route.path,
}));
onMounted(() => {
  initializeReaderLibrary();
  if (book.value) library.addHistory({ kind: 'book', id: book.value.id, title: book.value.title, path: route.path, image: book.value.cover, meta: book.value.author, date: new Date().toISOString() });
});
function toggleSave(): void {
  if (!book.value) return;
  const item = { kind: 'book' as const, id: book.value.id, title: book.value.title, path: route.path, image: book.value.cover, meta: book.value.author, date: new Date().toISOString() };
  toast(library.toggleSaved(item) ? 'বই সংরক্ষিত হয়েছে' : 'সংরক্ষণ সরানো হয়েছে');
}
function downloaded(): void { toast('ব্রাউজারের ডাউনলোড বা নতুন ট্যাবের মাধ্যমে ফাইল খুলুন'); }
</script>

<template>
  <div class="nc-container nc-page">
    <router-link class="mb-5 inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-link transition hover:underline" to="/pdf"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> সব বই</router-link>
    <AsyncState :status="status" :error="error" variant="reader" @retry="reload">
      <template v-if="book">
        <header class="mb-6 grid gap-3 border-b border-line pb-5">
          <p class="text-xs font-bold uppercase tracking-wider text-brand">পিডিএফ পাঠ</p><h1 class="text-3xl font-extrabold leading-tight text-ink sm:text-4xl">{{ book.title }}</h1><p v-if="book.author" class="text-muted">{{ book.author }}</p>
          <div class="flex flex-wrap gap-2">
            <button type="button" class="nc-btn-secondary" :aria-pressed="saved" @click="toggleSave"><i :class="saved ? 'fa-solid fa-bookmark text-brand' : 'fa-regular fa-bookmark'" aria-hidden="true"></i>{{ saved ? 'সংরক্ষিত' : 'সংরক্ষণ' }}</button>
            <a v-if="book.file" class="nc-btn-primary" :href="book.file" target="_blank" rel="noopener noreferrer" download @click="downloaded"><i class="fa-solid fa-download" aria-hidden="true"></i> ডাউনলোড</a>
            <a v-if="book.file" class="nc-btn-secondary" :href="book.file" target="_blank" rel="noopener noreferrer"><i class="fa-solid fa-up-right-from-square" aria-hidden="true"></i> নতুন ট্যাবে</a>
          </div>
          <p class="text-xs text-muted">{{ book.pages ? `${bn(book.pages)} পৃষ্ঠা · ` : '' }}{{ book.published }}</p>
        </header>
        <PdfFlipbook v-if="book.file" :src="book.file" :title="book.title" />
        <p v-else class="nc-empty"><i class="fa-solid fa-file-pdf text-2xl" aria-hidden="true"></i> এই বইয়ের ফাইল এখনো যুক্ত হয়নি।</p>
        <p v-if="book.description" class="mt-5 rounded-xl bg-soft p-4 text-sm leading-7 text-ink2">{{ book.description }}</p>
      </template>
      <p v-else class="nc-empty"><i class="fa-regular fa-circle-question text-2xl" aria-hidden="true"></i> এই বইটি পাওয়া যায়নি।</p>
    </AsyncState>
  </div>
</template>
