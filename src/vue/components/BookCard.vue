<script setup lang="ts">
import { img } from '../../utils';
import type { Book } from '../types';

defineProps<{ book: Book }>();
</script>

<template>
  <article class="group flex h-full flex-col">
    <router-link class="relative block aspect-[3/4] overflow-hidden rounded-lg rounded-r-xl border-l-4 border-brand bg-soft" :to="`/read_pdf/${book.id}`" tabindex="-1" aria-hidden="true">
      <img v-if="book.cover" class="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" :src="img(book.cover, 420)" :alt="book.title" loading="lazy" width="300" height="400" />
      <span v-else class="flex h-full items-center justify-center text-3xl text-muted"><i class="fa-solid fa-book" aria-hidden="true"></i></span>
    </router-link>
    <h3 class="mt-3 line-clamp-2 text-sm font-bold leading-6 text-ink sm:text-base"><router-link class="transition hover:text-link" :to="`/read_pdf/${book.id}`">{{ book.title }}</router-link></h3>
    <p v-if="book.author" class="mt-1 line-clamp-1 text-xs text-muted">{{ book.author }}</p>
    <p v-if="book.published" class="mt-1 text-xs text-muted">{{ book.published }}</p>
    <router-link class="mt-auto inline-flex min-h-10 items-center justify-center gap-2 pt-3 text-sm font-semibold text-brand transition hover:underline" :to="`/read_pdf/${book.id}`"><i class="fa-solid fa-book-open" aria-hidden="true"></i> পড়ুন</router-link>
  </article>
</template>
