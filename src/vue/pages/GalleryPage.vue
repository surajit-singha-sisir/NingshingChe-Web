<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import AsyncState from '../components/AsyncState.vue';
import InlineCarousel from '../components/InlineCarousel.vue';
import { api } from '../api';
import { useAsync } from '../composables/useAsync';
import { useMeta } from '../composables/useMeta';
import { bn, img } from '../../utils';

const { data, status, error, reload } = useAsync(() => api.galleries());
useMeta(() => ({
  title: 'ছবি ঘর',
  description: 'নিংশিং চে-র ছবি ও শিল্পকর্মের সংগ্রহ।',
  image: data.value?.[0]?.image || undefined,
  path: '/gallery',
}));
const items = computed(() => data.value ?? []);
const selected = ref<number | null>(null);
const category = ref('');
const categories = computed(() => [...new Set(items.value.map((item) => item.category).filter(Boolean))]);
const visible = computed(() => category.value ? items.value.filter((item) => item.category === category.value) : items.value);
function next(delta: number): void { if (selected.value === null || !visible.value.length) return; selected.value = (selected.value + delta + visible.value.length) % visible.value.length; }
function key(event: KeyboardEvent): void { if (selected.value === null) return; if (event.key === 'Escape') selected.value = null; if (event.key === 'ArrowLeft') next(-1); if (event.key === 'ArrowRight') next(1); }
onMounted(() => window.addEventListener('keydown', key));
onBeforeUnmount(() => window.removeEventListener('keydown', key));
</script>

<template>
  <div class="nc-container nc-page">
    <header class="mb-6 border-b border-line pb-5"><p class="text-xs font-bold uppercase tracking-[0.2em] text-brand">ছবির আর্কাইভ</p><h1 class="mt-2 text-3xl font-extrabold text-ink sm:text-4xl"><i class="fa-solid fa-images mr-2 text-brand" aria-hidden="true"></i>ছবি ঘর</h1><p class="mt-2 text-muted">{{ bn(items.length) }} টি ছবি · ছবিতে চাপ দিয়ে বড় করে দেখুন</p></header>
    <div v-if="categories.length" class="mb-6 flex flex-wrap gap-2"><button type="button" :class="['rounded-full px-4 py-2 text-sm font-semibold', !category ? 'bg-brand text-accentink' : 'bg-soft text-ink2']" @click="category = ''">সব</button><button v-for="value in categories" :key="value" type="button" :class="['rounded-full px-4 py-2 text-sm font-semibold', category === value ? 'bg-brand text-accentink' : 'bg-soft text-ink2']" @click="category = value">{{ value }}</button></div>
    <AsyncState :status="status" :error="error" variant="cards" @retry="reload">
      <InlineCarousel v-if="visible.length" :items="visible" label="ছবি ঘর" :max-slides="4">
        <button v-for="(item, index) in visible" :key="item.id" type="button" class="swiper-slide group relative aspect-square overflow-hidden rounded-xl bg-soft text-left" @click="selected = index"><img v-if="item.image" :src="img(item.image, 600)" :alt="item.title" class="h-full w-full object-cover transition duration-300 group-hover:scale-105" loading="lazy" /><span class="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-3 pt-8 text-sm font-semibold text-white">{{ item.title }}</span></button>
      </InlineCarousel>
      <p v-else class="nc-empty">এই বিভাগে ছবি পাওয়া যায়নি।</p>
    </AsyncState>
    <div v-if="selected !== null && visible[selected]" class="fixed inset-0 z-[120] grid place-items-center bg-slate-950/90 p-4" role="dialog" aria-modal="true" aria-label="ছবি দেখুন" @click.self="selected = null"><div class="relative w-full max-w-5xl"><img :src="img(visible[selected].image, 1600)" :alt="visible[selected].title" class="mx-auto max-h-[75vh] rounded-xl object-contain" /><div class="mt-3 flex items-center justify-between gap-3 text-white"><button type="button" class="nc-icon-button border-white/30 bg-white/10 text-white" aria-label="আগের ছবি" @click="next(-1)"><i class="fa-solid fa-chevron-left" aria-hidden="true"></i></button><div class="text-center"><p class="font-bold">{{ visible[selected].title }}</p><p class="text-sm text-white/70">{{ visible[selected].description }}</p></div><button type="button" class="nc-icon-button border-white/30 bg-white/10 text-white" aria-label="পরের ছবি" @click="next(1)"><i class="fa-solid fa-chevron-right" aria-hidden="true"></i></button></div><button type="button" class="absolute right-0 top-0 grid h-10 w-10 place-items-center rounded-full bg-black/50 text-white" aria-label="ছবি বন্ধ করুন" @click="selected = null"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button></div></div>
  </div>
</template>
