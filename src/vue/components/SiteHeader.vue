<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { currentTheme, toggleTheme } from '../theme';
import { initializeAuth, useAuth } from '../composables/useAuth';
import { todayBn } from '../../utils';

const emit = defineEmits<{ 'open-menu': [] }>();
const router = useRouter();
const term = ref('');
const theme = ref<'light' | 'dark'>('light');
const today = ref('');
const { user } = useAuth();

onMounted(() => {
  theme.value = currentTheme();
  today.value = todayBn();
  void initializeAuth();
});

const nav = computed(() => [
  { to: '/', label: 'হোম', icon: 'fa-house' },
  { to: '/recent', label: 'নতুন', icon: 'fa-clock' },
  { to: '/featured', label: 'ফিচার্ড', icon: 'fa-star' },
  { to: '/explore', label: 'এক্সপ্লোর', icon: 'fa-compass' },
  { to: '/lekhok', label: 'লেখক', icon: 'fa-users' },
  { to: '/pdf', label: 'বই', icon: 'fa-book' },
  { to: '/forum', label: 'ফোরাম', icon: 'fa-comments' },
  { to: '/music', label: 'সঙ্গীত', icon: 'fa-music' },
]);

function search(): void {
  const q = term.value.trim();
  if (!q) return;
  void router.push({ name: 'search', query: { q } });
}

function flip(): void {
  theme.value = toggleTheme();
}
</script>

<template>
  <header class="topbar" style="position:relative;z-index:40">
    <div class="border-b border-line bg-soft text-muted">
      <div class="nc-container flex min-h-9 items-center justify-between gap-3 py-1 text-xs sm:text-sm">
        <span class="hidden truncate sm:inline"><i class="fa-regular fa-calendar mr-1" aria-hidden="true"></i>{{ today }}</span>
        <span class="truncate sm:hidden">বিষ্ণুপ্রিয়া মণিপুরি তথ্যকোষ</span>
        <nav class="ml-auto flex items-center gap-1" aria-label="সংক্ষিপ্ত লিংক">
          <router-link class="hidden rounded-lg px-2 py-1.5 transition hover:bg-surface hover:text-ink sm:inline-flex" to="/about-us">আমাদের কথা</router-link>
          <router-link class="hidden rounded-lg px-2 py-1.5 transition hover:bg-surface hover:text-ink sm:inline-flex" to="/contact">যোগাযোগ</router-link>
          <router-link class="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 transition hover:bg-surface hover:text-ink" to="/admin"><i class="fa-solid fa-shield-halved" aria-hidden="true"></i> কোষাধ্যক্ষ</router-link>
        </nav>
      </div>
    </div>

    <div class="sticky top-0 z-50 border-b border-line bg-surface/95 shadow-card backdrop-blur">
      <div class="nc-container flex min-h-16 items-center gap-2 py-2 sm:min-h-20 sm:gap-3">
        <button type="button" class="nc-icon-button lg:hidden" aria-label="মেনু খুলুন" @click="emit('open-menu')">
          <i class="fa-solid fa-bars" aria-hidden="true"></i>
        </button>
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

        <div class="ml-auto flex items-center gap-1 sm:gap-1.5 lg:ml-0">
          <form class="hidden items-center gap-2 rounded-full border border-line bg-background px-3 py-2 text-muted md:flex" role="search" @submit.prevent="search">
            <i class="fa-solid fa-magnifying-glass text-xs" aria-hidden="true"></i>
            <label class="sr-only" for="site-search">খুঁজুন</label>
            <input id="site-search" v-model="term" class="w-28 bg-transparent text-sm text-ink outline-none placeholder:text-muted lg:w-40 xl:w-52" type="search" placeholder="খুঁজুন…" enterkeyhint="search" />
          </form>
          <router-link to="/search" class="nc-icon-button md:hidden" aria-label="খুঁজুন"><i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i></router-link>
          <router-link v-if="user" to="/my-dashboard" class="hidden min-w-0 items-center gap-2 rounded-full border border-line bg-surface px-2 py-1.5 text-sm font-semibold text-ink2 transition hover:border-brand hover:text-brand sm:flex" aria-label="পাঠকের ড্যাশবোর্ড">
            <img v-if="user.avatarUrl" :src="user.avatarUrl" alt="" class="h-8 w-8 rounded-full object-cover" referrerpolicy="no-referrer" />
            <span v-else class="grid h-8 w-8 place-items-center rounded-full bg-soft text-brand"><i class="fa-regular fa-user" aria-hidden="true"></i></span>
            <span class="hidden max-w-24 truncate xl:inline">{{ user.name }}</span>
          </router-link>
          <router-link v-else to="/login" class="nc-icon-button hidden sm:inline-grid" aria-label="লগইন"><i class="fa-regular fa-user" aria-hidden="true"></i></router-link>
          <button type="button" class="nc-icon-button" :aria-label="theme === 'dark' ? 'দিনের রঙ' : 'রাতের রঙ'" @click="flip">
            <i :class="theme === 'dark' ? 'fa-regular fa-sun' : 'fa-regular fa-moon'" aria-hidden="true"></i>
          </button>
        </div>
      </div>
    </div>
  </header>
</template>
