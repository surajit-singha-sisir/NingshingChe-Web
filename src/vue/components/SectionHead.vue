<script setup lang="ts">
defineProps<{ title: string; more?: string; icon?: string }>();
</script>

<template>
  <div class="mb-5 flex flex-wrap items-center justify-between gap-3">
    <h2 class="flex items-center gap-2 text-xl font-bold text-ink sm:text-2xl">
      <span class="h-6 w-1 rounded-full bg-gradient-to-b from-saffron to-brand" aria-hidden="true"></span>
      <i v-if="icon" :class="['fa-solid', icon, 'text-brand']" aria-hidden="true"></i>{{ title }}
    </h2>
    <router-link v-if="more" class="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-link transition hover:underline hover:underline-offset-4" :to="more">সব দেখুন <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i></router-link>
  </div>
</template>
