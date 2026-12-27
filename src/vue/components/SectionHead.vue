<script setup lang="ts">
withDefaults(defineProps<{ title: string; more?: string; icon?: string; subtitle?: string; action?: string }>(), { action: 'সব দেখুন' });
</script>

<template>
  <div class="mb-5 flex flex-wrap items-end justify-between gap-3 border-b border-line pb-3">
    <div>
      <h2 class="flex items-center gap-2 text-xl font-bold text-ink sm:text-2xl">
        <span class="h-6 w-1 rounded-full bg-brand" aria-hidden="true"></span>
        <i v-if="icon" :class="['fa-solid', icon, 'text-brand']" aria-hidden="true"></i>{{ title }}
      </h2>
      <p v-if="subtitle" class="mt-1 pl-3 text-sm text-muted">{{ subtitle }}</p>
    </div>
    <router-link v-if="more" class="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-link transition hover:underline hover:underline-offset-4" :to="more">{{ action }} <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i></router-link>
  </div>
</template>
