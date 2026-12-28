<script setup lang="ts">
const footerLinks = [
  { to: '/about-us', label: 'আমাদের কথা' },
  { to: '/info', label: 'তথ্য ও লিংক' },
  { to: '/contact', label: 'যোগাযোগ' },
  { to: '/privacy-policy', label: 'গোপনীয়তা' },
];
</script>

<template>
  <footer class="mt-8 border-t border-line bg-soft/60">
    <div class="nc-container flex flex-col gap-5 py-6 sm:flex-row sm:items-center sm:justify-between">
      <router-link class="flex items-center gap-3" to="/" aria-label="নিংশিং চে হোম">
        <img class="h-10 w-10 rounded-full bg-white object-contain p-0.5" src="https://surajit-singha-sisir.github.io/NingshingCheNew/NingshingChe-Logo.png" alt="" width="40" height="40" loading="lazy" />
        <span><span class="block text-lg font-extrabold text-ink">নিংশিং চে</span><span class="block text-xs text-muted">বিষ্ণুপ্রিয়া মণিপুরি তথ্যকোষ</span></span>
      </router-link>
      <nav class="flex flex-wrap gap-x-5 gap-y-2 text-sm text-ink2" aria-label="ফুটার লিংক">
        <router-link v-for="link in footerLinks" :key="link.to" class="inline-flex min-h-9 items-center transition hover:text-brand" :to="link.to">{{ link.label }}</router-link>
      </nav>
    </div>
    <div class="border-t border-line">
      <div class="nc-container flex flex-wrap items-center justify-between gap-2 py-3 text-xs text-muted">
        <p>© {{ new Date().getFullYear() }} নিংশিং চে · সর্বস্বত্ব সংরক্ষিত</p>
        <router-link to="/info" class="inline-flex min-h-9 items-center font-semibold text-link transition hover:underline">সব লিংক</router-link>
      </div>
    </div>
  </footer>
</template>
