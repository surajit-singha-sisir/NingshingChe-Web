<script setup lang="ts">
import AsyncState from '../components/AsyncState.vue';
import InlineCarousel from '../components/InlineCarousel.vue';
import { api } from '../api';
import { useAsync } from '../composables/useAsync';
import { useMeta } from '../composables/useMeta';
import { bn, img } from '../../utils';

const { data, status, error, reload } = useAsync(() => api.authors());
useMeta(() => ({
  title: 'লেখক',
  description: 'নিংশিং চে-র লেখক ও তাঁদের রচনা।',
  image: data.value?.[0]?.image || undefined,
  path: '/lekhok',
}));
</script>

<template>
  <div class="nc-container nc-page">
    <header class="mb-6 grid gap-2">
      <h1 class="nc-heading"><i class="fa-solid fa-users mr-2 text-brand" aria-hidden="true"></i>আমাদের লেখক</h1>
      <p class="nc-subheading">যাঁরা নিংশিং চে-র জন্য লিখছেন</p>
    </header>

    <AsyncState :status="status" :error="error" variant="authors" @retry="reload">
      <InlineCarousel :items="data ?? []" label="আমাদের লেখক" :max-slides="4">
        <router-link v-for="author in data ?? []" :key="author.id" class="swiper-slide group flex h-full flex-col items-center rounded-2xl border border-line bg-surface p-6 text-center shadow-card transition hover:-translate-y-1 hover:border-brand hover:shadow-lift" :to="`/author/${encodeURIComponent(author.name)}`">
          <span class="grid h-24 w-24 place-items-center overflow-hidden rounded-full ring-2 ring-gold ring-offset-4 ring-offset-surface">
            <img v-if="author.image" class="h-full w-full object-cover" :src="img(author.image, 240)" :alt="author.name" loading="lazy" width="120" height="120" />
            <span v-else class="text-3xl font-bold text-brand">{{ author.name.slice(0, 1) }}</span>
          </span>
          <span class="mt-4 text-lg font-bold text-ink transition group-hover:text-link">
            {{ author.name }}<i v-if="author.verified" class="fa-solid fa-circle-check ml-1 text-sm text-brand" aria-label="যাচাইকৃত"></i>
          </span>
          <span class="mt-1 text-sm text-muted">{{ author.role || 'লেখক' }}</span>
          <span class="mt-1 text-xs text-muted">{{ bn(author.count) }} টি লেখা</span>
          <p v-if="author.bio" class="mt-3 line-clamp-3 text-sm leading-6 text-muted">{{ author.bio }}</p>
        </router-link>
      </InlineCarousel>
    </AsyncState>
  </div>
</template>
