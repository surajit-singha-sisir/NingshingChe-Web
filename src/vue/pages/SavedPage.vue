<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import InlineCarousel from '../components/InlineCarousel.vue';
import { initializeReaderLibrary, useReaderLibrary, type LibraryItem, type LibraryKind } from '../composables/useReaderLibrary';
import { useMeta } from '../composables/useMeta';
import { bn, img } from '../../utils';

const library = useReaderLibrary();
const items = ref<LibraryItem[]>([]);
const active = ref<'all' | LibraryKind>('all');
useMeta(() => ({ title: 'সংরক্ষিত', path: '/saved', noindex: true }));
const tabs = [{ id: 'all', label: 'সব' }, { id: 'article', label: 'লেখা' }, { id: 'book', label: 'বই' }, { id: 'track', label: 'গান' }] as const;
const visible = computed(() => active.value === 'all' ? items.value : items.value.filter((item) => item.kind === active.value));
function load(): void { items.value = [...library.allSaved()]; }
function remove(item: LibraryItem): void { library.removeSaved(item.kind, item.id); load(); }
onMounted(() => { initializeReaderLibrary(); load(); });
watch(() => library.saved.value, load);
</script>

<template>
  <div class="nc-container nc-page">
    <header class="mb-6 border-b border-line pb-5"><p class="text-xs font-bold uppercase tracking-[0.2em] text-brand">আপনার সংগ্রহ</p><h1 class="mt-2 text-3xl font-extrabold text-ink sm:text-4xl"><i class="fa-solid fa-bookmark mr-2 text-brand" aria-hidden="true"></i>সংরক্ষিত</h1><p class="mt-2 text-muted">এই ব্রাউজারে রাখা লেখা, বই ও গান — অ্যাকাউন্ট ছাড়াও পাওয়া যাবে</p></header>
    <div class="no-scrollbar mb-6 flex gap-2 overflow-x-auto border-b border-line pb-3"><button v-for="tab in tabs" :key="tab.id" type="button" :class="['rounded-full px-4 py-2 text-sm font-semibold', active === tab.id ? 'bg-brand text-accentink' : 'bg-soft text-ink2']" @click="active = tab.id">{{ tab.label }} ({{ bn(tab.id === 'all' ? items.length : items.filter((item) => item.kind === tab.id).length) }})</button></div>
    <InlineCarousel v-if="visible.length" :items="visible" label="সংরক্ষিত" :max-slides="2">
      <div v-for="item in visible" :key="`${item.kind}-${item.id}`" class="swiper-slide flex gap-4 rounded-2xl border border-line bg-surface p-4">
        <router-link :to="item.path" class="h-24 w-20 shrink-0 overflow-hidden rounded-lg bg-soft"><img v-if="item.image" :src="img(item.image, 240)" alt="" class="h-full w-full object-cover" loading="lazy" /><span v-else class="grid h-full place-items-center text-brand"><i :class="item.kind === 'track' ? 'fa-solid fa-music' : item.kind === 'book' ? 'fa-solid fa-book' : 'fa-regular fa-newspaper'" aria-hidden="true"></i></span></router-link>
        <div class="min-w-0 flex-1"><p class="text-xs font-bold uppercase text-brand">{{ item.kind === 'article' ? 'লেখা' : item.kind === 'book' ? 'বই' : 'গান' }}</p><router-link :to="item.path" class="mt-1 line-clamp-2 font-bold leading-6 text-ink hover:text-brand">{{ item.title }}</router-link><p class="mt-2 line-clamp-1 text-xs text-muted">{{ item.meta }}</p><button type="button" class="mt-3 inline-flex min-h-9 items-center gap-2 text-sm font-semibold text-muted transition hover:text-red-600" @click="remove(item)"><i class="fa-regular fa-bookmark" aria-hidden="true"></i> সরান</button></div>
      </div>
    </InlineCarousel>
    <div v-else class="nc-empty min-h-64"><i class="fa-regular fa-bookmark text-4xl text-brand" aria-hidden="true"></i><h2 class="text-xl font-bold text-ink">সংগ্রহ খালি</h2><p>লেখা বা বইয়ের বুকমার্ক আইকনে চাপ দিলে তা এখানে থাকবে।</p><router-link class="nc-btn-primary" to="/">পড়া শুরু করুন</router-link></div>
  </div>
</template>
