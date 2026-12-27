<script setup lang="ts">
import { onMounted, ref } from 'vue';
import SiteFooter from './vue/components/SiteFooter.vue';
import SiteHeader from './vue/components/SiteHeader.vue';
import PortalDrawer from './vue/components/PortalDrawer.vue';
import ReaderBottomNav from './vue/components/ReaderBottomNav.vue';
import MiniPlayer from './vue/components/MiniPlayer.vue';
import { initializeTheme } from './vue/theme';
import { initializeReaderSettings } from './vue/composables/useReaderSettings';
import { initializeReaderLibrary } from './vue/composables/useReaderLibrary';

const drawerOpen = ref(false);
onMounted(() => {
  initializeTheme();
  initializeReaderSettings();
  initializeReaderLibrary();
});
</script>

<template>
  <a class="fixed left-4 top-[-5rem] z-[400] rounded-lg bg-brand px-4 py-2 font-semibold text-accentink shadow-lift transition focus:top-4" href="#main">মূল বিভাগে যান</a>
  <SiteHeader @open-menu="drawerOpen = true" />
  <main id="main" class="min-h-[60vh] flex-1 pb-20 outline-none md:pb-0">
    <router-view v-slot="{ Component, route }">
      <transition name="page" mode="out-in">
        <component :is="Component" :key="route.path.startsWith('/admin') ? route.name : route.fullPath" />
      </transition>
    </router-view>
  </main>
  <div class="pb-16 md:pb-0"><SiteFooter /></div>
  <MiniPlayer />
  <ReaderBottomNav @open-menu="drawerOpen = true" />
  <PortalDrawer :open="drawerOpen" @close="drawerOpen = false" />
</template>
