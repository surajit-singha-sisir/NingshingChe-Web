<script setup lang="ts">
import SiteFooter from './vue/components/SiteFooter.vue';
import SiteHeader from './vue/components/SiteHeader.vue';
</script>

<template>
  <a class="fixed left-4 top-[-5rem] z-[400] rounded-lg bg-gold px-4 py-2 font-semibold text-[#2a1505] shadow-lift transition focus:top-4" href="#main">মূল বিভাগে যান</a>
  <SiteHeader />
  <main id="main" class="min-h-[60vh] flex-1 outline-none">
    <router-view v-slot="{ Component, route }">
      <transition name="page" mode="out-in">
        <component :is="Component" :key="route.path.startsWith('/admin') ? route.name : route.fullPath" />
      </transition>
    </router-view>
  </main>
  <SiteFooter />
</template>
