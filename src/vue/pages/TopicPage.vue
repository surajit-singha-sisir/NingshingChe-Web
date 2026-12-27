<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import AsyncState from '../components/AsyncState.vue';
import { api } from '../api';
import { useAsync } from '../composables/useAsync';
import { useMeta } from '../composables/useMeta';
import { sanitizeHtml } from '../../sanitize';
import { bn } from '../../utils';

const route = useRoute();
const id = computed(() => String(route.params.id ?? ''));
const { data, status, error, reload } = useAsync(() => api.topic(id.value), [id]);

useMeta(() => ({ title: data.value?.title ?? 'আলোচনা', path: route.path }));
const body = computed(() => sanitizeHtml(data.value?.body ?? ''));
</script>

<template>
  <div class="nc-container nc-page">
    <router-link class="mb-5 inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-link transition hover:underline" to="/forum"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> ফোরামে ফিরুন</router-link>

    <AsyncState :status="status" :error="error" variant="topic" @retry="reload">
      <article v-if="data" class="mx-auto max-w-[78ch]">
        <header class="mb-6 grid gap-3">
          <h1 class="text-3xl font-bold leading-tight text-ink sm:text-4xl">{{ data.title }}</h1>
          <div class="flex flex-wrap gap-x-4 gap-y-2 border-y border-line py-3 text-sm text-muted">
            <span><i class="fa-regular fa-user mr-1" aria-hidden="true"></i>{{ data.author }}</span>
            <span><i class="fa-regular fa-comment mr-1" aria-hidden="true"></i>{{ bn(data.replies.length) }} উত্তর</span>
            <span><i class="fa-regular fa-eye mr-1" aria-hidden="true"></i>{{ bn(data.views) }}</span>
          </div>
        </header>
        <div class="article__body text-ink2" v-html="body"></div>
      </article>

      <section class="mx-auto mt-10 max-w-[78ch]">
        <h2 class="mb-5 text-2xl font-bold text-ink">উত্তর</h2>
        <ul v-if="data?.replies.length" class="grid gap-4">
          <li v-for="reply in data.replies" :key="reply.id" class="flex gap-3 rounded-2xl border border-line bg-surface p-4">
            <span class="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-soft font-bold text-brand">{{ reply.author.slice(0, 1) }}</span>
            <div class="min-w-0">
              <p class="flex flex-wrap items-baseline gap-2 font-bold text-ink">
                {{ reply.author }}<i v-if="reply.official" class="fa-solid fa-circle-check text-brand" aria-label="সরকারি"></i><span class="text-xs font-normal text-muted">{{ reply.date }}</span>
              </p>
              <p class="mt-1 text-sm leading-7 text-ink2">{{ reply.body }}</p>
            </div>
          </li>
        </ul>
        <p v-else class="nc-empty"><i class="fa-regular fa-comment text-2xl" aria-hidden="true"></i><span>এখনো কোনো উত্তর নেই।</span></p>
      </section>
    </AsyncState>
  </div>
</template>
