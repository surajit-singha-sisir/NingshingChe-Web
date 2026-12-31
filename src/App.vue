<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import SiteFooter from './vue/components/SiteFooter.vue';
import SiteHeader from './vue/components/SiteHeader.vue';
import PortalDrawer from './vue/components/PortalDrawer.vue';
import ReaderBottomNav from './vue/components/ReaderBottomNav.vue';
import MiniPlayer from './vue/components/MiniPlayer.vue';
import ToastNotifications from './vue/components/ToastNotifications.vue';
import { useToast } from './vue/composables/useToast';
import { initializeTheme } from './vue/theme';
import { initializeReaderSettings } from './vue/composables/useReaderSettings';
import { initializeReaderLibrary } from './vue/composables/useReaderLibrary';

const drawerOpen = ref(false);
const { toasts, dismiss: dismissToast } = useToast();
const route = useRoute();
const isStudio = computed(() => route.meta.dashboard === true);
onMounted(() => {
  initializeTheme();
  initializeReaderSettings();
  initializeReaderLibrary();
});
</script>

<template>
  <a class="fixed left-4 top-[-5rem] z-[400] rounded-lg bg-brand px-4 py-2 font-semibold text-accentink shadow-lift transition focus:top-4" href="#main">মূল বিভাগে যান</a>
  <SiteHeader v-if="!isStudio" @open-menu="drawerOpen = true" />
  <main id="main" :class="isStudio ? 'min-h-screen flex-1 outline-none' : 'min-h-[60vh] flex-1 pb-20 outline-none md:pb-0'">
    <router-view v-slot="{ Component, route }">
      <transition name="page" mode="out-in">
        <component :is="Component" :key="route.meta.dashboard ? route.name : route.fullPath" />
      </transition>
    </router-view>
  </main>
  <div v-if="!isStudio" class="pb-16 md:pb-0"><SiteFooter /></div>
  <MiniPlayer v-if="!isStudio" />
  <ReaderBottomNav v-if="!isStudio" @open-menu="drawerOpen = true" />
  <PortalDrawer v-if="!isStudio" :open="drawerOpen" @close="drawerOpen = false" />
  <ToastNotifications :toasts="toasts" @dismiss="dismissToast" />
</template>
