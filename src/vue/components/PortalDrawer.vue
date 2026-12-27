<script setup lang="ts">
import { onBeforeUnmount, onMounted, watch } from 'vue';
import { useRoute } from 'vue-router';
import { useAuth } from '../composables/useAuth';

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ close: [] }>();
const route = useRoute();
const { user } = useAuth();

const groups = [
  {
    title: 'পাঠক',
    items: [
      { to: '/', label: 'হোম', icon: 'fa-house' },
      { to: '/featured', label: 'ফিচার্ড', icon: 'fa-star' },
      { to: '/explore', label: 'এক্সপ্লোর', icon: 'fa-compass' },
      { to: '/pdf', label: 'পিডিএফ আর্কাইভ', icon: 'fa-book-open' },
      { to: '/music', label: 'মিউজিক', icon: 'fa-music' },
      { to: '/videos', label: 'ভিডিও', icon: 'fa-circle-play' },
      { to: '/search', label: 'সার্চ', icon: 'fa-magnifying-glass' },
      { to: '/saved', label: 'সংরক্ষিত', icon: 'fa-bookmark' },
    ],
  },
  {
    title: 'আর্কাইভ',
    items: [
      { to: '/issues', label: 'বার্ষিক সংখ্যা', icon: 'fa-calendar-days' },
      { to: '/explore?tab=categories', label: 'বিভাগ', icon: 'fa-layer-group' },
      { to: '/gallery', label: 'ছবি ঘর', icon: 'fa-images' },
    ],
  },
  {
    title: 'সম্প্রদায়',
    items: [
      { to: '/about-us', label: 'আমাদের কথা', icon: 'fa-circle-info' },
      { to: '/lekhok', label: 'লেখক', icon: 'fa-users' },
      { to: '/contributors', label: 'অবদানকারী', icon: 'fa-award' },
      { to: '/forum', label: 'ফোরাম', icon: 'fa-comments' },
    ],
  },
  {
    title: 'অ্যাকাউন্ট',
    items: [
      { to: '/my-dashboard', label: 'ড্যাশবোর্ড', icon: 'fa-chart-pie' },
      { to: '/history', label: 'পঠনের ইতিহাস', icon: 'fa-clock-rotate-left' },
      { to: '/settings', label: 'সেটিংস', icon: 'fa-sliders' },
    ],
  },
];

function close(): void { emit('close'); }
function onKey(event: KeyboardEvent): void { if (event.key === 'Escape' && props.open) close(); }
onMounted(() => window.addEventListener('keydown', onKey));
onBeforeUnmount(() => window.removeEventListener('keydown', onKey));
watch(() => route.fullPath, close);
</script>

<template>
  <Transition name="drawer-fade">
      <div v-if="open" class="fixed inset-0 z-[100]" role="dialog" aria-modal="true" aria-label="নিংশিং চে মেনু">
        <button type="button" class="absolute inset-0 h-full w-full cursor-default bg-slate-950/45 backdrop-blur-sm" aria-label="মেনু বন্ধ করুন" @click="close"></button>
        <Transition name="drawer-slide" appear>
          <aside class="relative flex h-full w-[min(88vw,360px)] flex-col overflow-y-auto border-r border-line bg-surface shadow-2xl">
            <div class="flex items-start justify-between gap-3 border-b border-line bg-brand p-5 text-white">
              <div>
                <p class="text-2xl font-extrabold">নিংশিং চে</p>
                <p class="mt-1 text-sm text-white/75">বিষ্ণুপ্রিয়া মণিপুরি তথ্যকোষ</p>
              </div>
              <button type="button" class="grid h-10 w-10 place-items-center rounded-full border border-white/30 text-white transition hover:bg-white/15" aria-label="মেনু বন্ধ করুন" @click="close"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
            </div>

            <router-link v-if="user" to="/my-dashboard" class="m-4 flex items-center gap-3 rounded-2xl bg-soft p-3 text-ink transition hover:ring-1 hover:ring-brand" @click="close">
              <img v-if="user.avatarUrl" :src="user.avatarUrl" alt="" class="h-11 w-11 rounded-full object-cover" referrerpolicy="no-referrer" />
              <span v-else class="grid h-11 w-11 place-items-center rounded-full bg-surface text-brand"><i class="fa-regular fa-user" aria-hidden="true"></i></span>
              <span class="min-w-0 flex-1"><span class="block truncate font-bold">{{ user.name }}</span><span class="block text-xs text-muted">ড্যাশবোর্ড দেখুন</span></span>
              <i class="fa-solid fa-chevron-right text-xs text-muted" aria-hidden="true"></i>
            </router-link>
            <router-link v-else to="/login" class="m-4 flex items-center justify-center gap-2 rounded-2xl border border-line p-3 text-sm font-bold text-brand transition hover:bg-soft" @click="close"><i class="fa-regular fa-user" aria-hidden="true"></i> লগইন / নিবন্ধন</router-link>

            <nav class="flex-1 px-3 pb-6" aria-label="ড্রয়্যার মেনু">
              <section v-for="group in groups" :key="group.title" class="mt-3">
                <h2 class="px-3 pb-1 pt-2 text-xs font-bold uppercase tracking-wider text-muted">{{ group.title }}</h2>
                <router-link v-for="item in group.items" :key="item.to" :to="item.to" class="flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-ink2 transition hover:bg-soft hover:text-brand" active-class="bg-soft text-brand" @click="close">
                  <i :class="['fa-solid', item.icon, 'w-5 text-center text-brand']" aria-hidden="true"></i>{{ item.label }}
                </router-link>
              </section>
            </nav>
            <div class="border-t border-line p-4 text-xs leading-6 text-muted">
              <router-link to="/settings" class="mr-3 inline-flex min-h-9 items-center gap-2 text-brand" @click="close"><i class="fa-solid fa-circle-half-stroke" aria-hidden="true"></i> থিম: সিস্টেম / লাইট / ডার্ক</router-link>
              <p>ইমার ঠারে সাহিত্য ও সংস্কৃতি</p>
            </div>
          </aside>
        </Transition>
      </div>
  </Transition>
</template>

<style scoped>
.drawer-fade-enter-active, .drawer-fade-leave-active { transition: opacity .2s ease; }
.drawer-fade-enter-from, .drawer-fade-leave-to { opacity: 0; }
.drawer-slide-enter-active, .drawer-slide-leave-active { transition: transform .24s ease; }
.drawer-slide-enter-from, .drawer-slide-leave-to { transform: translateX(-100%); }
</style>
