<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { currentTheme, toggleTheme } from '../theme';
import { initializeAuth, signOutReader, useAuth } from '../composables/useAuth';
import { todayBn } from '../../utils';

const router = useRouter();
const open = ref(false);
const term = ref('');
const theme = ref<'light' | 'dark'>('light');
const today = ref('');
const { user } = useAuth();
onMounted(() => {
  theme.value = currentTheme();
  today.value = todayBn();
  void initializeAuth();
});

async function logout(): Promise<void> {
  open.value = false;
  try {
    await signOutReader();
    await router.push('/');
  } catch {
    // Keep the menu usable if the network is unavailable; the profile page
    // reports the actual authentication error.
  }
}

const nav = computed(() => [
  { to: '/', label: 'হোম', icon: 'fa-house' },
  { to: '/recent', label: 'নতুন', icon: 'fa-clock' },
  { to: '/featured', label: 'ফিচার্ড', icon: 'fa-star' },
  { to: '/lekhok', label: 'লেখক', icon: 'fa-users' },
  { to: '/pdf', label: 'বই', icon: 'fa-book' },
  { to: '/forum', label: 'ফোরাম', icon: 'fa-comments' },
  { to: '/music', label: 'সঙ্গীত', icon: 'fa-music' },
]);

function search(): void {
  const q = term.value.trim();
  if (!q) return;
  open.value = false;
  void router.push({ name: 'search', query: { q } });
}

function flip(): void {
  theme.value = toggleTheme();
}
</script>

<template>
  <header class="topbar">
    <div class="border-b border-line bg-soft text-muted">
      <div class="nc-container flex min-h-9 items-center justify-between gap-3 py-1 text-xs sm:text-sm">
      <span class="hidden truncate sm:inline"><i class="fa-regular fa-calendar mr-1" aria-hidden="true"></i>{{ today }}</span>
      <nav class="ml-auto flex items-center gap-1" aria-label="সংক্ষিপ্ত লিংক">
        <router-link class="hidden rounded-lg px-2 py-1.5 transition hover:bg-surface hover:text-ink sm:inline-flex" to="/about-us">আমাদের কথা</router-link>
        <router-link class="hidden rounded-lg px-2 py-1.5 transition hover:bg-surface hover:text-ink sm:inline-flex" to="/contact">যোগাযোগ</router-link>
        <router-link class="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 transition hover:bg-surface hover:text-ink" to="/admin"><i class="fa-solid fa-shield-halved" aria-hidden="true"></i> কোষাধ্যক্ষ</router-link>
      </nav>
      </div>
    </div>
  </header>

  <div class="sticky top-0 z-50 border-b border-line bg-surface shadow-card">
    <div class="nc-container flex min-h-16 items-center gap-3 py-2 sm:min-h-20">
      <router-link class="flex min-w-0 items-center gap-2.5 sm:gap-3" to="/">
        <img class="h-10 w-10 shrink-0 rounded-full bg-white object-contain p-0.5 sm:h-12 sm:w-12" src="https://surajit-singha-sisir.github.io/NingshingCheNew/NingshingChe-Logo.png" alt="নিংশিং চে" width="48" height="48" />
        <span class="min-w-0">
          <span class="block whitespace-nowrap text-lg font-extrabold text-ink sm:text-2xl">নিংশিং চে</span>
          <span class="hidden truncate text-xs text-muted md:block">বিষ্ণুপ্রিয়া মণিপুরি তথ্যকোষ</span>
        </span>
      </router-link>

      <nav class="ml-auto hidden items-center gap-0.5 lg:flex" aria-label="প্রধান মেনু">
        <router-link v-for="item in nav" :key="item.to" class="rounded-xl px-2.5 py-2 text-sm font-semibold text-ink2 transition hover:bg-soft hover:text-brand xl:px-3" :to="item.to" active-class="bg-soft text-brand" exact-active-class="bg-soft text-brand">
          <i :class="['fa-solid', item.icon, 'mr-1 text-xs']" aria-hidden="true"></i>{{ item.label }}
        </router-link>
      </nav>

      <div class="ml-auto flex items-center gap-1.5 lg:ml-0">
        <form class="hidden items-center gap-2 rounded-full border border-line bg-background px-3 py-2 text-muted md:flex" role="search" @submit.prevent="search">
          <i class="fa-solid fa-magnifying-glass text-xs" aria-hidden="true"></i>
          <label class="sr-only" for="site-search">খুঁজুন</label>
          <input id="site-search" v-model="term" class="w-28 bg-transparent text-sm text-ink outline-none placeholder:text-muted lg:w-40 xl:w-52" type="search" placeholder="খুঁজুন…" enterkeyhint="search" />
        </form>
        <router-link v-if="user" to="/profile" class="hidden min-w-0 items-center gap-2 rounded-full border border-line bg-surface px-2 py-1.5 text-sm font-semibold text-ink2 transition hover:border-brand hover:text-brand sm:flex" aria-label="প্রোফাইল">
          <img v-if="user.avatarUrl" :src="user.avatarUrl" alt="" class="h-8 w-8 rounded-full object-cover" referrerpolicy="no-referrer" />
          <span v-else class="grid h-8 w-8 place-items-center rounded-full bg-soft text-brand"><i class="fa-regular fa-user" aria-hidden="true"></i></span>
          <span class="hidden max-w-24 truncate xl:inline">{{ user.name }}</span>
        </router-link>
        <router-link v-else to="/login" class="nc-icon-button hidden sm:inline-grid" aria-label="লগইন"><i class="fa-regular fa-user" aria-hidden="true"></i></router-link>
        <button type="button" class="nc-icon-button" :aria-label="theme === 'dark' ? 'দিনের রঙ' : 'রাতের রঙ'" @click="flip">
          <i :class="theme === 'dark' ? 'fa-regular fa-sun' : 'fa-regular fa-moon'" aria-hidden="true"></i>
        </button>
        <button type="button" class="nc-icon-button lg:hidden" :aria-expanded="open" aria-controls="mobile-nav" @click="open = !open">
          <i :class="open ? 'fa-solid fa-xmark' : 'fa-solid fa-bars'" aria-hidden="true"></i>
          <span class="sr-only">মেনু</span>
        </button>
      </div>
    </div>

    <div v-show="open" id="mobile-nav" class="border-t border-line lg:hidden">
      <div class="nc-container py-4">
        <form class="mb-3 flex items-center gap-2 rounded-full border border-line bg-background px-4 py-2 text-muted md:hidden" role="search" @submit.prevent="search">
          <i class="fa-solid fa-magnifying-glass text-xs" aria-hidden="true"></i>
          <label class="sr-only" for="mobile-search">খুঁজুন</label>
          <input id="mobile-search" v-model="term" class="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-muted" type="search" placeholder="লেখা, লেখক বা বিষয় খুঁজুন…" enterkeyhint="search" />
          <button type="submit" class="text-sm font-semibold text-brand">খুঁজুন</button>
        </form>
        <nav class="grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label="মোবাইল মেনু">
          <router-link v-for="item in nav" :key="item.to" class="flex items-center gap-2 rounded-xl px-3 py-3 text-sm font-semibold text-ink2 transition hover:bg-soft hover:text-brand" :to="item.to" active-class="bg-soft text-brand" exact-active-class="bg-soft text-brand" @click="open = false">
            <i :class="['fa-solid', item.icon, 'w-4 text-center text-brand']" aria-hidden="true"></i>{{ item.label }}
          </router-link>
        </nav>
        <div class="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
          <router-link class="rounded-lg px-3 py-2 text-sm text-muted transition hover:bg-soft hover:text-ink" to="/about-us" @click="open = false">আমাদের কথা</router-link>
          <router-link class="rounded-lg px-3 py-2 text-sm text-muted transition hover:bg-soft hover:text-ink" to="/contact" @click="open = false">যোগাযোগ</router-link>
        </div>
        <div class="mt-3 border-t border-line pt-3">
          <router-link v-if="user" to="/profile" class="flex items-center gap-3 rounded-xl bg-soft p-3 text-ink transition hover:text-brand" @click="open = false">
            <img v-if="user.avatarUrl" :src="user.avatarUrl" alt="" class="h-10 w-10 rounded-full object-cover" referrerpolicy="no-referrer" />
            <span v-else class="grid h-10 w-10 place-items-center rounded-full bg-surface text-brand"><i class="fa-regular fa-user" aria-hidden="true"></i></span>
            <span class="min-w-0 flex-1"><span class="block truncate text-sm font-semibold">{{ user.name }}</span><span class="block text-xs text-muted">প্রোফাইল দেখুন</span></span>
            <i class="fa-solid fa-chevron-right text-xs text-muted" aria-hidden="true"></i>
          </router-link>
          <router-link v-else to="/login" class="flex items-center justify-center gap-2 rounded-xl border border-line px-4 py-3 text-sm font-semibold text-ink transition hover:border-brand hover:text-brand" @click="open = false"><i class="fa-regular fa-user" aria-hidden="true"></i> লগইন / নিবন্ধন</router-link>
          <button v-if="user" type="button" class="mt-2 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm text-muted transition hover:bg-soft hover:text-ink" @click="logout"><i class="fa-solid fa-right-from-bracket" aria-hidden="true"></i> লগআউট</button>
        </div>
      </div>
    </div>
  </div>
</template>
