<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import InlineCarousel from '../components/InlineCarousel.vue';
import { initializeReaderLibrary, useReaderLibrary, type LibraryItem, type LibraryKind } from '../composables/useReaderLibrary';
import { useMeta } from '../composables/useMeta';
import { bn, img, toast } from '../../utils';

const library = useReaderLibrary();
const items = ref<LibraryItem[]>([]);
const active = ref<'all' | LibraryKind>('all');
useMeta(() => ({ title: 'পঠনের ইতিহাস', path: '/history', noindex: true }));
const visible = computed(() => active.value === 'all' ? items.value : items.value.filter((item) => item.kind === active.value));
const tabs: { id: 'all' | LibraryKind; label: string }[] = [{ id: 'all', label: 'সব' }, { id: 'article', label: 'লেখা' }, { id: 'book', label: 'বই' }, { id: 'track', label: 'গান' }];
function load(): void { items.value = [...library.allHistory()]; }
function clear(): void { if (window.confirm('এই ব্রাউজারের পঠনের ইতিহাস মুছে ফেলবেন?')) { library.clearHistory(); load(); toast('পঠনের ইতিহাস মুছে ফেলা হয়েছে'); } }
onMounted(() => { initializeReaderLibrary(); load(); });
</script>

<template>
  <div class="nc-container nc-page">
    <header class="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5"><div><p class="text-xs font-bold uppercase tracking-[0.2em] text-brand">ফিরে পড়ুন</p><h1 class="mt-2 text-3xl font-extrabold text-ink sm:text-4xl"><i class="fa-solid fa-clock-rotate-left mr-2 text-brand" aria-hidden="true"></i>পঠনের ইতিহাস</h1><p class="mt-2 text-muted">এই ব্রাউজারে সর্বশেষ {{ bn(items.length) }} টি আইটেম</p></div><button v-if="items.length" type="button" class="nc-btn-secondary" @click="clear"><i class="fa-regular fa-trash-can" aria-hidden="true"></i> ইতিহাস মুছুন</button></header>
    <div class="no-scrollbar mb-6 flex gap-2 overflow-x-auto border-b border-line pb-3"><button v-for="tab in tabs" :key="tab.id" type="button" :class="['rounded-full px-4 py-2 text-sm font-semibold', active === tab.id ? 'bg-brand text-accentink' : 'bg-soft text-ink2']" @click="active = tab.id">{{ tab.label }}</button></div>
    <InlineCarousel v-if="visible.length" :items="visible" label="পঠনের ইতিহাস" :max-slides="2">
      <div v-for="item in visible" :key="`${item.kind}-${item.id}`" class="swiper-slide flex items-center gap-4 rounded-xl border border-line bg-surface p-4"><router-link :to="item.path" class="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-soft"><img v-if="item.image" :src="img(item.image, 160)" alt="" class="h-full w-full object-cover" loading="lazy" /><span v-else class="grid h-full place-items-center text-brand"><i class="fa-solid fa-book-open" aria-hidden="true"></i></span></router-link><div class="min-w-0 flex-1"><p class="text-xs font-bold text-brand">{{ item.kind === 'article' ? 'লেখা' : item.kind === 'book' ? 'বই' : 'গান' }}</p><router-link :to="item.path" class="mt-1 block truncate font-bold text-ink hover:text-brand">{{ item.title }}</router-link><p class="mt-1 text-xs text-muted">{{ item.meta }}</p></div><time class="hidden text-xs text-muted sm:block">{{ new Date(item.date).toLocaleDateString('bn-BD') }}</time></div>
    </InlineCarousel>
    <div v-else class="nc-empty min-h-64"><i class="fa-solid fa-clock-rotate-left text-4xl text-brand" aria-hidden="true"></i><h2 class="text-xl font-bold text-ink">ইতিহাস খালি</h2><p>লেখা, বই বা গান খুললে তা এখানে দেখা যাবে।</p><router-link class="nc-btn-primary" to="/">হোমে যান</router-link></div>
  </div>
</template>
