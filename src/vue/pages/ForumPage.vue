<script setup lang="ts">
import { computed } from 'vue';
import AsyncState from '../components/AsyncState.vue';
import { api } from '../api';
import { useAsync } from '../composables/useAsync';
import { useMeta } from '../composables/useMeta';
import { bn } from '../../utils';

const { data, status, error, reload } = useAsync(() => api.forum());
useMeta(() => ({ title: 'ফোরাম', path: '/forum' }));

const categories = computed(() => data.value?.categories ?? []);
const discussions = computed(() => data.value?.discussions ?? []);
const categoryName = (id: string) => categories.value.find((category) => category.id === id)?.title ?? 'সাধারণ';
</script>

<template>
  <div class="nc-container nc-page">
    <header class="mb-6 grid gap-2">
      <h1 class="nc-heading"><i class="fa-solid fa-comments mr-2 text-brand" aria-hidden="true"></i>ফোরাম</h1>
      <p class="nc-subheading">বিষ্ণুপ্রিয়া মণিপুরি ভাষা, সাহিত্য আর সংস্কৃতি নিয়ে আলোচনা</p>
    </header>

    <AsyncState :status="status" :error="error" variant="forum" @retry="reload">
      <div v-if="categories.length" class="mb-6 flex flex-wrap gap-2">
        <span v-for="category in categories" :key="category.id" class="nc-chip">
          {{ category.title }}<span v-if="category.locked" class="rounded-full bg-surface px-2 py-0.5 text-[10px] text-muted"><i class="fa-solid fa-lock" aria-hidden="true"></i></span>
        </span>
      </div>

      <ul v-if="discussions.length" class="grid gap-4">
        <li v-for="topic in discussions" :key="topic.id" class="rounded-2xl border border-line bg-surface p-4 shadow-card transition hover:border-brand sm:p-5">
          <router-link class="inline-flex items-center gap-2 text-lg font-bold text-ink transition hover:text-link" :to="`/forum/${topic.id}`">
            <i v-if="topic.official" class="fa-solid fa-circle-check text-brand" aria-label="সরকারি"></i>{{ topic.title }}
          </router-link>
          <p class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
            <span><i class="fa-regular fa-user mr-1" aria-hidden="true"></i>{{ topic.author }}</span>
            <span><i class="fa-regular fa-comment mr-1" aria-hidden="true"></i>{{ bn(topic.replies) }} উত্তর</span>
            <span><i class="fa-regular fa-eye mr-1" aria-hidden="true"></i>{{ bn(topic.views) }}</span>
            <span class="rounded-full bg-soft px-2.5 py-1 text-link">{{ categoryName(topic.categoryId) }}</span>
          </p>
          <p class="mt-2 text-sm leading-6 text-muted">{{ topic.excerpt }}</p>
        </li>
      </ul>
      <p v-else class="nc-empty"><i class="fa-regular fa-comments text-2xl" aria-hidden="true"></i><span>এখনো কোনো আলোচনা শুরু হয়নি।</span></p>
    </AsyncState>
  </div>
</template>
