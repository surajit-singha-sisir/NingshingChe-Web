<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import AsyncState from '../components/AsyncState.vue';
import { api } from '../api';
import { useAsync } from '../composables/useAsync';
import { useMeta } from '../composables/useMeta';
import { initializeAuth, useAuth } from '../composables/useAuth';
import { readerApi } from '../readerApi';
import { bn, img } from '../../utils';

const router = useRouter();
const { data, status, error, reload } = useAsync(() => api.forum());
useMeta(() => ({
  title: 'ফোরাম',
  description: 'বিষ্ণুপ্রিয়া মণিপুরি ভাষা, সাহিত্য আর সংস্কৃতি নিয়ে আলোচনা।',
  image: data.value?.discussions?.[0]?.image || undefined,
  path: '/forum',
}));
const { user } = useAuth();
const categories = computed(() => data.value?.categories ?? []);
const discussions = computed(() => data.value?.discussions ?? []);
const order = ref<'recent' | 'popular' | 'official'>('recent');
const orders: { id: 'recent' | 'popular' | 'official'; label: string }[] = [{ id: 'recent', label: 'সাম্প্রতিক' }, { id: 'popular', label: 'জনপ্রিয়' }, { id: 'official', label: 'সরকারি' }];
const category = ref('');
const query = ref('');
const composing = ref(false);
const categorySlug = ref('');
const title = ref('');
const body = ref('');
const busy = ref(false);
const formError = ref('');
const pendingNotice = ref('');
const filtered = computed(() => {
  let list = [...discussions.value];
  if (category.value) list = list.filter((topic) => topic.categoryId === category.value);
  if (order.value === 'popular') list.sort((a, b) => b.replies - a.replies || b.views - a.views);
  else if (order.value === 'official') list = list.filter((topic) => topic.official).sort((a, b) => b.lastReplyAt.localeCompare(a.lastReplyAt));
  else list.sort((a, b) => b.lastReplyAt.localeCompare(a.lastReplyAt));
  const needle = query.value.trim().toLocaleLowerCase('bn');
  if (needle) list = list.filter((topic) => `${topic.title} ${topic.excerpt} ${topic.author}`.toLocaleLowerCase('bn').includes(needle));
  return list;
});
function categoryName(id: string): string { return categories.value.find((item) => item.id === id)?.title || 'সাধারণ'; }
function openComposer(): void {
  if (!user.value) { void router.push({ name: 'login', query: { next: '/forum' } }); return; }
  composing.value = true; categorySlug.value = categories.value[0]?.slug || ''; formError.value = ''; pendingNotice.value = '';
}
async function create(): Promise<void> {
  formError.value = '';
  pendingNotice.value = '';
  if (!user.value) { await openComposer(); return; }
  if (!categorySlug.value || title.value.trim().length < 2 || body.value.trim().length < 2) { formError.value = 'বিভাগ, শিরোনাম ও লেখা দিন।'; return; }
  busy.value = true;
  try {
    const created = await readerApi.createDiscussion(categorySlug.value, title.value.trim(), body.value.trim());
    const discussion = created?.discussion;
    const id = discussion?.id;
    const pending = discussion?.status === 'Draft';
    if (!pending && !id) throw new Error('The discussion was not created.');
    composing.value = false; title.value = ''; body.value = '';
    if (pending) {
      pendingNotice.value = 'আলোচনা জমা হয়েছে। প্রশাসকের অনুমোদনের পর এটি প্রকাশ পাবে।';
      await reload();
    } else {
      await router.push(`/forum/${id}`);
    }
  } catch { formError.value = 'আলোচনা শুরু করা যায়নি। লগইন ও সংযোগ পরীক্ষা করুন।'; }
  finally { busy.value = false; }
}
onMounted(() => { void initializeAuth(); });
</script>

<template>
  <div class="nc-container nc-page">
    <header class="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
      <div><p class="text-xs font-bold uppercase tracking-[0.2em] text-brand">পাঠকদের সভা</p><h1 class="mt-2 text-3xl font-extrabold text-ink sm:text-4xl"><i class="fa-regular fa-comments mr-2 text-brand" aria-hidden="true"></i>ফোরাম</h1><p class="mt-2 text-muted">বিষ্ণুপ্রিয়া মণিপুরি ভাষা, সাহিত্য আর সংস্কৃতি নিয়ে আলোচনা</p></div>
      <button type="button" class="nc-btn-primary" @click="openComposer"><i class="fa-solid fa-plus" aria-hidden="true"></i> নতুন আলোচনা</button>
    </header>

    <section v-if="composing" class="mb-6 rounded-2xl border border-brand/30 bg-surface p-5">
      <h2 class="text-xl font-bold text-ink">নতুন আলোচনা শুরু করুন</h2><p class="mt-1 text-sm text-muted">আলোচনাটি প্রশাসকের অনুমোদনের পর পাঠকের অ্যাকাউন্টের নামে প্রকাশিত হবে।</p>
      <form class="mt-5 grid gap-4" @submit.prevent="create">
        <label class="grid gap-1.5 text-sm font-semibold text-ink2"><span>বিভাগ</span><select v-model="categorySlug" class="rounded-xl border border-line bg-background px-3 py-3 text-ink outline-none focus:border-brand"><option v-for="item in categories" :key="item.id" :value="item.slug">{{ item.title }}</option></select></label>
        <label class="grid gap-1.5 text-sm font-semibold text-ink2"><span>শিরোনাম</span><input v-model="title" type="text" maxlength="200" class="rounded-xl border border-line bg-background px-3 py-3 text-ink outline-none focus:border-brand" placeholder="আলোচনার শিরোনাম" /></label>
        <label class="grid gap-1.5 text-sm font-semibold text-ink2"><span>লেখা</span><textarea v-model="body" rows="6" maxlength="20000" class="rounded-xl border border-line bg-background p-3 text-ink outline-none focus:border-brand" placeholder="আপনার ভাবনা লিখুন…"></textarea></label>
        <p v-if="formError" class="rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">{{ formError }}</p>
        <div class="flex flex-wrap gap-3"><button type="submit" class="nc-btn-primary" :disabled="busy"><i :class="busy ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-paper-plane'" aria-hidden="true"></i> পর্যালোচনার জন্য পাঠান</button><button type="button" class="nc-btn-secondary" @click="composing = false">বাতিল</button></div>
      </form>
    </section>

    <p v-if="pendingNotice" class="mb-6 rounded-2xl border border-green-200 bg-green-50 p-4 text-sm font-semibold text-green-800" role="status"><i class="fa-solid fa-circle-check mr-2" aria-hidden="true"></i>{{ pendingNotice }}</p>

    <AsyncState :status="status" :error="error" variant="forum" @retry="reload">
      <div class="mb-5 hidden gap-3 sm:grid sm:grid-cols-3"><div class="rounded-xl bg-soft p-4"><p class="text-2xl font-bold text-brand">{{ bn(discussions.length) }}</p><p class="text-sm text-muted">আলোচনা</p></div><div class="rounded-xl bg-soft p-4"><p class="text-2xl font-bold text-brand">{{ bn(discussions.reduce((sum, topic) => sum + topic.replies, 0)) }}</p><p class="text-sm text-muted">উত্তর</p></div><div class="rounded-xl bg-soft p-4"><p class="text-2xl font-bold text-brand">{{ bn(categories.length) }}</p><p class="text-sm text-muted">বিভাগ</p></div></div>
      <div class="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center"><label class="flex min-h-11 flex-1 items-center gap-2 rounded-full border border-line bg-surface px-4 text-muted focus-within:border-brand"><i class="fa-solid fa-magnifying-glass text-xs" aria-hidden="true"></i><span class="sr-only">ফোরাম খুঁজুন</span><input v-model="query" type="search" class="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none" placeholder="আলোচনা খুঁজুন…" /></label><div class="no-scrollbar flex gap-2 overflow-x-auto"><button v-for="item in orders" :key="item.id" type="button" :class="['rounded-full px-4 py-2 text-sm font-semibold', order === item.id ? 'bg-brand text-accentink' : 'bg-soft text-ink2']" @click="order = item.id">{{ item.label }}</button></div></div>
      <div class="mb-6 flex flex-wrap gap-2"><button type="button" :class="['rounded-full px-4 py-2 text-sm font-semibold', !category ? 'bg-brand text-accentink' : 'bg-soft text-ink2']" @click="category = ''">সব বিভাগ</button><button v-for="item in categories" :key="item.id" type="button" :class="['rounded-full px-4 py-2 text-sm font-semibold', category === item.id ? 'bg-brand text-accentink' : 'bg-soft text-ink2']" @click="category = item.id">{{ item.title }}<i v-if="item.locked" class="fa-solid fa-lock ml-2 text-xs" aria-hidden="true"></i></button></div>

      <ul v-if="filtered.length" class="grid gap-3" aria-label="ফোরাম আলোচনা">
        <li v-for="topic in filtered" :key="topic.id">
          <article class="flex gap-3 rounded-2xl border border-line bg-surface p-3 transition hover:border-brand sm:gap-4 sm:p-4">
            <router-link :to="`/forum/${topic.id}`" class="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-soft sm:h-24 sm:w-24" tabindex="-1" aria-hidden="true">
              <img v-if="topic.image" :src="img(topic.image, 240)" :alt="topic.title" class="h-full w-full object-cover" loading="lazy" width="120" height="120" />
              <span v-else class="grid h-full place-items-center text-2xl text-muted"><i class="fa-regular fa-comments" aria-hidden="true"></i></span>
            </router-link>
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2 text-xs text-muted"><span class="rounded-full bg-soft px-2.5 py-1 font-semibold text-brand">{{ categoryName(topic.categoryId) }}</span><span v-if="topic.official" class="inline-flex items-center gap-1 text-brand"><i class="fa-solid fa-circle-check" aria-hidden="true"></i> সরকারি</span></div>
              <router-link class="mt-1 block text-base font-bold leading-7 text-ink transition hover:text-link sm:text-lg" :to="`/forum/${topic.id}`">{{ topic.title }}</router-link>
              <p class="mt-1 line-clamp-2 text-sm leading-6 text-muted">{{ topic.excerpt }}</p>
              <p class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted"><span>{{ topic.author }}</span><span class="hidden sm:inline-flex"><i class="fa-regular fa-comment mr-1" aria-hidden="true"></i>{{ bn(topic.replies) }} উত্তর</span><span class="hidden sm:inline-flex"><i class="fa-regular fa-eye mr-1" aria-hidden="true"></i>{{ bn(topic.views) }}</span></p>
            </div>
          </article>
        </li>
      </ul>
      <p v-else class="nc-empty"><i class="fa-regular fa-comments text-2xl" aria-hidden="true"></i><span>এই অনুসন্ধানে কোনো আলোচনা নেই।</span></p>
    </AsyncState>
  </div>
</template>
