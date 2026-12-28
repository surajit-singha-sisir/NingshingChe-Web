<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import { bn, img } from '../../utils';
import type { AuthorProfile } from '../types';

const props = defineProps<{ author: AuthorProfile }>();
const expanded = ref(false);
const description = ref<HTMLElement | null>(null);
const expandedHeight = ref(0);
const descriptionId = useId();
const canExpand = computed(() => Array.from(props.author.bio || '').length > 120);

function measureDescription(): void {
  if (description.value) expandedHeight.value = description.value.scrollHeight;
}
function toggleDescription(): void {
  if (!expanded.value) measureDescription();
  expanded.value = !expanded.value;
}
function handleResize(): void {
  if (expanded.value) measureDescription();
}

onMounted(() => window.addEventListener('resize', handleResize));
onBeforeUnmount(() => window.removeEventListener('resize', handleResize));
watch(() => props.author.bio, () => { expanded.value = false; });
</script>

<template>
  <section class="rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6" aria-label="লেখকের প্রোফাইল">
    <div class="flex flex-col gap-4 sm:flex-row sm:items-center">
      <span class="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-full bg-soft ring-2 ring-gold ring-offset-4 ring-offset-surface sm:h-24 sm:w-24">
        <img v-if="author.image" class="h-full w-full object-cover" :src="img(author.image, 240)" :alt="author.name" width="120" height="120" />
        <span v-else class="text-3xl font-bold text-brand">{{ author.name.slice(0, 1) }}</span>
      </span>
      <div class="min-w-0">
        <div class="flex flex-wrap items-center gap-2">
          <h1 class="text-2xl font-extrabold text-ink sm:text-3xl">{{ author.name }}</h1>
          <i v-if="author.verified" class="fa-solid fa-circle-check text-lg text-brand" aria-label="যাচাইকৃত লেখক" title="যাচাইকৃত"></i>
        </div>
        <p class="mt-1 text-sm font-semibold text-muted">{{ author.role || 'লেখক' }}</p>
        <p class="mt-1 text-xs text-muted">
          <span v-if="author.location">{{ author.location }} · </span>{{ bn(author.count) }} টি লেখা
        </p>
      </div>
    </div>

    <div v-if="author.bio" class="mt-5">
      <p
        :id="descriptionId"
        ref="description"
        class="author-description text-sm leading-6 text-muted"
        :class="{ 'is-expanded': expanded }"
        :style="{ maxHeight: expanded && expandedHeight ? `${expandedHeight}px` : undefined }"
      >{{ author.bio }}</p>
      <button
        v-if="canExpand"
        type="button"
        class="mt-3 inline-flex min-h-10 items-center gap-2 rounded-full px-3 py-1.5 text-sm font-semibold text-link transition hover:bg-soft hover:underline"
        :aria-expanded="expanded"
        :aria-controls="descriptionId"
        @click="toggleDescription"
      >
        {{ expanded ? 'See less' : 'See more' }}
        <i :class="expanded ? 'fa-solid fa-chevron-up' : 'fa-solid fa-chevron-down'" aria-hidden="true"></i>
      </button>
    </div>
  </section>
</template>

<style scoped>
.author-description {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  overflow: hidden;
  max-height: 4.5rem;
  text-overflow: ellipsis;
  transition: max-height 300ms ease;
}

.author-description.is-expanded {
  display: block;
  -webkit-line-clamp: unset;
  max-height: none;
}
</style>
