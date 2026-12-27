<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from 'vue';
import type { VideoItem } from '../types';
import { img, videoEmbedUrl } from '../../utils';

const props = defineProps<{ video: VideoItem }>();
const emit = defineEmits<{ close: [] }>();
const embed = computed(() => videoEmbedUrl(props.video.url));
function key(event: KeyboardEvent): void { if (event.key === 'Escape') emit('close'); }
onMounted(() => window.addEventListener('keydown', key));
onBeforeUnmount(() => window.removeEventListener('keydown', key));
</script>

<template>
  <div class="fixed inset-0 z-[120] grid place-items-center bg-slate-950/80 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" :aria-label="video.title" @click.self="emit('close')">
    <div class="w-full max-w-4xl overflow-hidden rounded-2xl border border-white/10 bg-surface shadow-2xl">
      <div class="flex items-center justify-between gap-3 border-b border-line p-4">
        <h2 class="text-lg font-bold text-ink">{{ video.title }}</h2>
        <button type="button" class="nc-icon-button" aria-label="ভিডিও বন্ধ করুন" @click="emit('close')"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
      </div>
      <div class="aspect-video w-full bg-black">
        <iframe v-if="embed" class="h-full w-full border-0" :src="embed" :title="video.title" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>
        <img v-else-if="video.thumbnail" :src="img(video.thumbnail, 1200)" :alt="video.title" class="h-full w-full object-cover opacity-80" />
        <div v-else class="grid h-full place-items-center text-white"><i class="fa-solid fa-circle-play text-5xl" aria-hidden="true"></i></div>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-3 p-4">
        <p class="max-w-2xl text-sm leading-6 text-muted">{{ video.description }}</p>
        <a :href="video.url" target="_blank" rel="noopener noreferrer" class="nc-btn-secondary"><i class="fa-solid fa-up-right-from-square" aria-hidden="true"></i> মূল ভিডিও</a>
      </div>
    </div>
  </div>
</template>
