<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import InlineCarousel from '../components/InlineCarousel.vue';
import { readerApi, type ProfileItemsRpc, type PublicProfileRpc } from '../readerApi';
import { useMeta } from '../composables/useMeta';
import { useAuth } from '../composables/useAuth';
import { bn } from '../../utils';

const route = useRoute();
const { user } = useAuth();
const id = computed(() => String(route.params.id || ''));
const profile = ref<PublicProfileRpc | null>(null);
const items = ref<Record<string, unknown>[]>([]);
const totals = ref<Record<string, number>>({});
const active = ref('articles');
const loading = ref(true);
const error = ref('');
useMeta(() => ({
  title: profile.value?.name ? `${profile.value.name} — পাঠক` : 'পাঠকের প্রোফাইল',
  description: profile.value?.designation || (profile.value?.name ? `${profile.value.name} — নিংশিং চে পাঠকের প্রোফাইল` : undefined),
  image: profile.value?.avatar_url || undefined,
  path: route.path,
}));
const tabs = [{ id: 'articles', label: 'লেখা' }, { id: 'songs', label: 'গান' }, { id: 'threads', label: 'আলোচনা' }, { id: 'answers', label: 'উত্তর' }];
function text(item: Record<string, unknown>, key: string): string { return typeof item[key] === 'string' ? item[key] as string : ''; }
function number(item: Record<string, unknown>, key: string): number { return Number(item[key]) || 0; }
function title(item: Record<string, unknown>): string { return text(item, 'title') || text(item, 'discussion_title') || 'পাঠকের অবদান'; }
function path(item: Record<string, unknown>): string {
  if (active.value === 'articles') {
    const slug = text(item, 'slug');
    const date = text(item, 'published_date').slice(0, 10);
    return slug.includes('/') ? slug : `/${date.slice(0, 4)}/${date.slice(5, 7)}/${slug}.kehem`;
  }
  if (active.value === 'songs') return `/music?track=${text(item, 'id')}`;
  if (active.value === 'threads') return `/forum/${text(item, 'id')}`;
  return `/forum/${text(item, 'discussion_id')}`;
}
async function loadItems(kind: string): Promise<void> {
  active.value = kind;
  items.value = [];
  try {
    const page = await readerApi.profileItems(id.value, kind, 20, 0);
    items.value = page?.items ?? [];
    totals.value = { ...totals.value, [kind]: page?.total || 0 };
  } catch { error.value = 'এই তালিকা লোড করা যায়নি।'; }
}
async function load(): Promise<void> {
  loading.value = true; error.value = ''; profile.value = null;
  try {
    const [publicProfile, counts] = await Promise.all([
      readerApi.publicProfile(id.value), readerApi.profileItems(id.value, 'counts', 1, 0),
    ]);
    if (!publicProfile) { error.value = 'এই পাঠকের প্রোফাইল পাওয়া যায়নি অথবা প্রাইভেট।'; return; }
    profile.value = publicProfile;
    totals.value = counts?.totals ? { ...counts.totals } : {};
    await loadItems('articles');
  } catch { error.value = 'প্রোফাইল লোড করা যায়নি।'; }
  finally { loading.value = false; }
}
watch(id, () => { if (id.value) void load(); });
onMounted(() => { if (id.value) void load(); });
</script>

<template>
  <div class="nc-container nc-page">
    <div v-if="loading" class="nc-empty min-h-64"><i class="fa-solid fa-spinner fa-spin text-3xl text-brand" aria-hidden="true"></i><p>পাঠকের প্রোফাইল লোড হচ্ছে…</p></div>
    <p v-else-if="error" class="nc-empty min-h-64"><i class="fa-regular fa-circle-question text-3xl text-brand" aria-hidden="true"></i><span>{{ error }}</span><router-link class="nc-btn-secondary" to="/contributors">অবদানকারীর তালিকা</router-link></p>
    <template v-else-if="profile">
      <header class="rounded-2xl border border-line bg-surface p-5 sm:p-6">
        <div class="flex flex-col gap-5 sm:flex-row sm:items-center">
          <img v-if="profile.avatar_url" :src="profile.avatar_url" :alt="profile.name" class="h-24 w-24 rounded-full object-cover" referrerpolicy="no-referrer" /><span v-else class="grid h-24 w-24 place-items-center rounded-full bg-soft text-4xl font-bold text-brand">{{ (profile.name || 'প').charAt(0) }}</span>
          <div class="min-w-0 flex-1"><p class="text-xs font-bold uppercase tracking-wider text-brand">নিংশিং চে পাঠক</p><h1 class="mt-1 text-3xl font-extrabold text-ink">{{ profile.name || 'পাঠক' }}</h1><p v-if="profile.designation" class="mt-2 text-muted">{{ profile.designation }}</p><p v-if="profile.address" class="mt-1 text-sm text-muted">{{ profile.address }}</p></div>
          <router-link v-if="user?.id === profile.id" to="/my-dashboard" class="nc-btn-secondary">আমার ড্যাশবোর্ড</router-link>
        </div>
        <div class="mt-6 grid grid-cols-2 gap-3 border-t border-line pt-5 sm:grid-cols-4"><div class="rounded-xl bg-soft p-3 text-center"><p class="text-2xl font-bold text-brand">{{ bn(profile.points || 0) }}</p><p class="text-xs text-muted">মোট পয়েন্ট</p></div><div class="rounded-xl bg-soft p-3 text-center"><p class="text-2xl font-bold text-brand">{{ bn(profile.total_views || 0) }}</p><p class="text-xs text-muted">পাঠ</p></div><div class="rounded-xl bg-soft p-3 text-center"><p class="text-2xl font-bold text-brand">{{ bn(profile.visitors || 0) }}</p><p class="text-xs text-muted">পাঠক</p></div><div class="rounded-xl bg-soft p-3 text-center"><p class="text-2xl font-bold text-brand">{{ bn(profile.minutes_listened || 0) }}</p><p class="text-xs text-muted">মিনিট শ্রবণ</p></div></div>
      </header>
      <div class="no-scrollbar mt-6 flex gap-2 overflow-x-auto border-b border-line pb-3" role="tablist"><button v-for="tab in tabs" :key="tab.id" type="button" role="tab" :aria-selected="active === tab.id" :class="['rounded-full px-4 py-2 text-sm font-semibold', active === tab.id ? 'bg-brand text-accentink' : 'bg-soft text-ink2']" @click="loadItems(tab.id)">{{ tab.label }} ({{ bn(totals[tab.id] || 0) }})</button></div>
      <InlineCarousel v-if="items.length" :items="items" label="পাঠকের অবদান" :max-slides="2">
        <article v-for="(item, index) in items" :key="text(item, 'id') || index" class="swiper-slide rounded-xl border border-line bg-surface p-4"><router-link :to="path(item)" class="text-lg font-bold text-ink hover:text-brand">{{ title(item) }}</router-link><p v-if="text(item, 'excerpt') || text(item, 'body')" class="mt-2 line-clamp-3 text-sm leading-6 text-muted">{{ text(item, 'excerpt') || text(item, 'body') }}</p><p class="mt-2 text-xs text-muted">{{ text(item, 'category_title') || text(item, 'artist') || text(item, 'author_name') }} · {{ bn(number(item, 'views_count') || number(item, 'replies_count') || number(item, 'like_count')) }}</p></article>
      </InlineCarousel>
      <p v-else class="nc-empty mt-5">এই তালিকায় এখনো কিছু নেই।</p>
    </template>
  </div>
</template>
