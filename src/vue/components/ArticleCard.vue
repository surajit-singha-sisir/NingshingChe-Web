<script setup lang="ts">
import { img } from '../../utils';
import type { Article } from '../types';

const props = withDefaults(defineProps<{ article: Article; size?: 'default' | 'wide' | 'compact' }>(), { size: 'default' });
</script>

<template>
  <article :class="['group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-card transition duration-200 hover:-translate-y-1 hover:shadow-lift', size === 'wide' ? 'sm:col-span-2 sm:grid sm:grid-cols-2' : '']">
    <router-link :class="['relative block overflow-hidden bg-soft', size === 'wide' ? 'aspect-[16/10] sm:aspect-auto sm:min-h-[280px] sm:h-full' : 'aspect-[16/10]']" :to="article.path" tabindex="-1" aria-hidden="true">
      <img v-if="article.image" class="h-full w-full object-cover transition duration-500 group-hover:scale-105" :src="img(article.image, size === 'wide' ? 900 : 520)" :alt="article.title" loading="lazy" decoding="async" width="520" height="300" />
      <span v-else class="flex h-full w-full items-center justify-center bg-soft text-2xl text-muted" aria-hidden="true"><i class="fa-regular fa-image"></i></span>
      <span v-if="article.special" class="absolute left-3 top-3 rounded-full bg-black/45 px-3 py-1 text-xs font-semibold text-white backdrop-blur">বিশেষ</span>
    </router-link>
    <div class="flex flex-1 flex-col gap-3 p-4 sm:p-5">
      <router-link v-if="article.category" class="nc-chip" :to="`/category/${encodeURIComponent(article.category)}`">{{ article.category }}</router-link>
      <h3 :class="['font-bold leading-relaxed text-ink', size === 'compact' ? 'text-base' : 'text-lg sm:text-xl']"><router-link class="line-clamp-3 transition hover:text-link" :to="article.path">{{ article.title }}</router-link></h3>
      <p v-if="article.excerpt" class="line-clamp-3 text-sm text-muted">{{ article.excerpt }}</p>
      <div class="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-dashed border-line pt-3 text-xs text-muted">
        <span><i class="fa-regular fa-user mr-1 text-saffron" aria-hidden="true"></i>{{ article.author || 'নিংশিং চে' }}</span>
        <span><i class="fa-regular fa-calendar mr-1 text-saffron" aria-hidden="true"></i>{{ article.date }}</span>
        <span><i class="fa-regular fa-clock mr-1 text-saffron" aria-hidden="true"></i>{{ article.minutes }} মিনিট</span>
      </div>
    </div>
  </article>
</template>
