<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';

const emit = defineEmits<{ 'open-menu': [] }>();
const route = useRoute();
const hidden = computed(() => route.path.startsWith('/admin'));
const tabs = [
  { key: 'menu', label: 'মেনু', icon: 'fa-bars', to: '' },
  { key: 'home', label: 'ঘর', icon: 'fa-house', to: '/' },
  { key: 'music', label: 'মিউজিক', icon: 'fa-music', to: '/music' },
  { key: 'forum', label: 'ফোরাম', icon: 'fa-comments', to: '/forum' },
];
function active(to: string): boolean {
  if (!to) return false;
  if (to === '/') return route.path === '/';
  return route.path === to || route.path.startsWith(`${to}/`);
}
</script>

<template>
  <nav v-if="!hidden" class="fixed inset-x-0 bottom-0 z-[70] border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_30px_rgba(23,27,46,0.08)] backdrop-blur md:hidden" aria-label="নিচের নেভিগেশন">
    <div class="grid grid-cols-4">
      <button type="button" class="flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-semibold text-ink2 transition active:bg-soft" @click="emit('open-menu')">
        <i class="fa-solid fa-bars text-lg text-brand" aria-hidden="true"></i><span>মেনু</span>
      </button>
      <router-link v-for="tab in tabs.filter((item) => item.key !== 'menu')" :key="tab.key" :to="tab.to" class="flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-semibold transition" :class="active(tab.to) ? 'bg-soft text-brand' : 'text-ink2'">
        <i :class="['fa-solid', tab.icon, 'text-lg', active(tab.to) ? 'text-brand' : 'text-muted']" aria-hidden="true"></i><span>{{ tab.label }}</span>
      </router-link>
    </div>
  </nav>
</template>
