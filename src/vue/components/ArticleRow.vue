<script setup lang="ts">
import { img } from '../../utils';
import type { Article } from '../types';

withDefaults(defineProps<{ article: Article; index?: number }>(), { index: undefined });
</script>

<template>
  <article class="flex gap-3 border-b border-line py-4 last:border-0 sm:gap-4">
    <span v-if="index !== undefined" class="w-7 shrink-0 pt-1 text-center text-2xl font-bold text-line">{{ index + 1 }}</span>
    <router-link :to="article.path" class="h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-soft sm:h-24 sm:w-24" tabindex="-1" aria-hidden="true">
      <img v-if="article.image" :src="img(article.image, 240)" alt="" class="h-full w-full object-cover" loading="lazy" width="96" height="96" />
      <span v-else class="grid h-full place-items-center text-muted"><i class="fa-regular fa-image" aria-hidden="true"></i></span>
    </router-link>
    <div class="min-w-0 flex-1">
      <p v-if="article.category" class="text-xs font-bold text-brand">{{ article.category }}</p>
      <h3 class="mt-1 line-clamp-2 text-base font-bold leading-6 text-ink sm:text-lg"><router-link :to="article.path" class="transition hover:text-link">{{ article.title }}</router-link></h3>
      <p class="mt-1 text-xs text-muted">{{ article.author || 'নিংশিং চে' }} · {{ article.date }} · {{ article.minutes }} মিনিট</p>
    </div>
  </article>
</template>
