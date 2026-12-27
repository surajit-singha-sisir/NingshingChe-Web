<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { initializeAuth, useAuth } from '../composables/useAuth';
import InlineCarousel from '../components/InlineCarousel.vue';
import { readerApi, type ContributorRpc } from '../readerApi';
import { useMeta } from '../composables/useMeta';
import { bn } from '../../utils';

const { user, ready } = useAuth();
const contributors = ref<ContributorRpc[]>([]);
const month = ref('');
const loading = ref(false);
const error = ref('');
useMeta(() => ({
  title: 'অবদানকারী',
  description: 'নিংশিং চে-র অবদানকারী ও পাঠক তালিকা।',
  image: contributors.value?.[0]?.avatar_url || undefined,
  path: '/contributors',
}));
onMounted(async () => {
  await initializeAuth();
  if (!user.value) return;
  loading.value = true;
  try {
    const board = await readerApi.contributors(100);
    contributors.value = board?.contributors ?? [];
    month.value = board?.month_key ?? '';
  } catch { error.value = 'অবদানকারীদের তালিকা এখন লোড হচ্ছে না। আবার চেষ্টা করুন।'; }
  finally { loading.value = false; }
});
</script>

<template>
  <div class="nc-container nc-page">
    <header class="mb-6 border-b border-line pb-5"><p class="text-xs font-bold uppercase tracking-[0.2em] text-brand">পাঠক থেকে পাঠক</p><h1 class="mt-2 text-3xl font-extrabold text-ink sm:text-4xl"><i class="fa-solid fa-award mr-2 text-brand" aria-hidden="true"></i>সেরা অবদানকারী</h1><p class="mt-2 text-muted">লেখা, গান ও ফোরামের অবদানের মাসিক তালিকা</p></header>
    <div v-if="!ready" class="nc-empty min-h-64"><i class="fa-solid fa-spinner fa-spin text-3xl text-brand" aria-hidden="true"></i><p>লোড হচ্ছে…</p></div>
    <div v-else-if="!user" class="nc-empty min-h-64"><i class="fa-regular fa-user text-4xl text-brand" aria-hidden="true"></i><h2 class="text-xl font-bold text-ink">লগইন প্রয়োজন</h2><p>অবদানকারীর তালিকা দেখতে পাঠকের অ্যাকাউন্টে লগইন করুন।</p><router-link class="nc-btn-primary" :to="{ name: 'login', query: { next: '/contributors' } }">লগইন করুন</router-link></div>
    <div v-else-if="loading" class="nc-empty min-h-64"><i class="fa-solid fa-spinner fa-spin text-3xl text-brand" aria-hidden="true"></i><p>তালিকা লোড হচ্ছে…</p></div>
    <div v-else-if="error" class="nc-empty"><p>{{ error }}</p><button type="button" class="nc-btn-secondary" @click="$router.go(0)">আবার চেষ্টা করুন</button></div>
    <template v-else>
      <div class="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-soft p-4"><div><p class="text-sm text-muted">মাস</p><p class="text-lg font-bold text-ink">{{ month || 'চলতি মাস' }}</p></div><router-link to="/my-dashboard" class="nc-btn-secondary">আমার ড্যাশবোর্ড</router-link></div>
      <InlineCarousel v-if="contributors.length" :items="contributors" label="সেরা অবদানকারী" :max-slides="2">
        <router-link v-for="(contributor, index) in contributors" :key="contributor.user_id" :to="`/reader/${contributor.user_id}`" class="swiper-slide flex items-center gap-4 rounded-2xl border border-line bg-surface p-4 transition hover:border-brand">
          <span class="w-7 text-center text-xl font-bold text-line">{{ bn(index + 1) }}</span><img v-if="contributor.avatar_url" :src="contributor.avatar_url" alt="" class="h-14 w-14 rounded-full object-cover" referrerpolicy="no-referrer" /><span v-else class="grid h-14 w-14 place-items-center rounded-full bg-soft text-xl font-bold text-brand">{{ (contributor.name || 'প').charAt(0) }}</span><span class="min-w-0 flex-1"><span class="block truncate text-lg font-bold text-ink">{{ contributor.name || 'পাঠক' }}</span><span class="mt-1 block text-xs text-muted">{{ bn(contributor.articles || 0) }} লেখা · {{ bn(contributor.songs || 0) }} গান · {{ bn(contributor.comments || 0) }} মন্তব্য</span></span><span class="rounded-full bg-soft px-3 py-1.5 text-sm font-bold text-brand">{{ bn(contributor.points || 0) }} পয়েন্ট</span>
        </router-link>
      </InlineCarousel>
      <p v-else class="nc-empty">এই মাসে এখনো কোনো পয়েন্ট জমা হয়নি।</p>
    </template>
  </div>
</template>
