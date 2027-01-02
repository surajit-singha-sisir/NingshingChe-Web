<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import DashboardSidebar from './DashboardSidebar.vue';
import { currentTheme, toggleTheme } from '../../theme';
import { studioNavGroups, studioNavItems } from '../../studio-nav';

const props = defineProps<{
  active: string;
  title?: string;
}>();

const router = useRouter();
const sidebarOpen = ref(false);
const sidebarCollapsed = ref(false);
const theme = ref<'light' | 'dark'>('light');
const activeItem = computed(() => studioNavItems.find((item) => item.id === props.active) || studioNavItems[0]);

function selectSection(id: string): void {
  sidebarOpen.value = false;
  if (id === 'overview') void router.push('/studio');
  else if (id === 'articles') void router.push('/studio/articles');
  else if (id === 'categories') void router.push('/studio/categories');
  else if (id === 'books') void router.push('/studio/books');
  else if (id === 'music') void router.push('/studio/music');
  else if (id === 'forum') void router.push('/studio/forum');
  else if (id === 'writers') void router.push('/studio/writers');
  else if (id === 'translation') void router.push('/studio/translation');
  else void router.push({ path: '/studio', query: { section: id } });
}

function flipTheme(): void {
  theme.value = toggleTheme();
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') sidebarOpen.value = false;
}

onMounted(() => {
  theme.value = currentTheme();
  window.addEventListener('keydown', onKeydown);
});
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown));
</script>

<template>
  <div class="font-dashboard min-h-screen bg-background text-ink">
    <DashboardSidebar
      :open="sidebarOpen"
      :collapsed="sidebarCollapsed"
      :groups="studioNavGroups"
      :active="active"
      @close="sidebarOpen = false"
      @select="selectSection"
      @toggle-collapse="sidebarCollapsed = !sidebarCollapsed"
    />

    <div class="min-h-screen transition-[padding] duration-300" :class="sidebarCollapsed ? 'lg:pl-20' : 'lg:pl-72'">
      <header class="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur">
        <div class="flex min-h-16 items-center gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <button type="button" class="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line text-ink2 transition hover:border-brand hover:text-brand lg:hidden" aria-label="Open navigation" @click="sidebarOpen = true">
            <i class="fa-solid fa-bars" aria-hidden="true"></i>
          </button>
          <div class="min-w-0">
            <p class="text-xs font-bold uppercase tracking-wider text-brand">Ningshing Che</p>
            <h1 class="truncate text-xl font-extrabold text-ink sm:text-2xl">{{ title || activeItem.label }}</h1>
          </div>
          <div class="ml-auto flex items-center gap-2">
            <router-link to="/search" class="hidden min-h-10 items-center gap-2 rounded-xl border border-line px-3 text-sm font-semibold text-muted transition hover:border-brand hover:text-brand md:inline-flex" aria-label="Search the site">
              <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i><span>Search</span>
            </router-link>
            <button type="button" class="grid h-10 w-10 place-items-center rounded-xl border border-line text-muted transition hover:border-brand hover:text-brand" :aria-label="theme === 'dark' ? 'Use light theme' : 'Use dark theme'" @click="flipTheme">
              <i :class="['fa-regular', theme === 'dark' ? 'fa-sun' : 'fa-moon']" aria-hidden="true"></i>
            </button>
            <span class="grid h-10 w-10 place-items-center rounded-full bg-soft text-brand" aria-label="Editorial account"><i class="fa-regular fa-user" aria-hidden="true"></i></span>
          </div>
        </div>
      </header>

      <div class="mx-auto w-full max-w-[1500px] p-4 sm:p-6 lg:p-8">
        <slot :theme="theme" />
      </div>
    </div>
  </div>
</template>
