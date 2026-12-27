<script setup lang="ts">
import { useMeta } from '../composables/useMeta';
useMeta(() => ({ title: 'পাতাটি পাওয়া যায়নি' }));
</script>

<template>
  <div class="nc-container-narrow nc-page">
    <div class="nc-empty min-h-[50vh]">
      <i class="fa-solid fa-compass text-4xl text-brand" aria-hidden="true"></i>
      <h1 class="nc-heading">৪০৪ — পাতাটি পাওয়া যায়নি</h1>
      <p class="nc-subheading">ঠিকানাটি ভুল হতে পারে, অথবা লেখাটি সরানো হয়েছে।</p>
      <div class="mt-2 flex flex-wrap justify-center gap-3">
        <router-link class="nc-btn-primary" to="/">হোমে ফিরুন</router-link>
        <router-link class="nc-btn-secondary" to="/search">খুঁজুন</router-link>
      </div>
    </div>
  </div>
</template>
