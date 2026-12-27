<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useMeta } from '../composables/useMeta';
import { authErrorMessage, completeOAuthCallback } from '../composables/useAuth';

const router = useRouter();
const error = ref('');
useMeta(() => ({ title: 'লগইন সম্পূর্ণ হচ্ছে', path: '/auth/callback', noindex: true }));

onMounted(async () => {
  try {
    const profile = await completeOAuthCallback();
    if (profile) await router.replace('/profile');
    else error.value = 'লগইন সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।';
  } catch (cause) {
    error.value = authErrorMessage(cause);
  }
});
</script>

<template>
  <div class="nc-container-narrow nc-page">
    <div class="nc-empty min-h-[50vh]" role="status">
      <template v-if="!error">
        <i class="fa-solid fa-spinner fa-spin text-4xl text-brand" aria-hidden="true"></i>
        <h1 class="nc-heading">লগইন সম্পন্ন হচ্ছে</h1>
        <p class="nc-subheading">অপেক্ষা করুন, আপনাকে প্রোফাইলে নিয়ে যাওয়া হচ্ছে।</p>
      </template>
      <template v-else>
        <i class="fa-solid fa-circle-exclamation text-4xl text-brand" aria-hidden="true"></i>
        <h1 class="nc-heading">লগইন করা যায়নি</h1>
        <p class="max-w-md text-sm leading-6 text-muted" role="alert">{{ error }}</p>
        <router-link class="nc-btn-primary" :to="{ name: 'login' }">লগইনে ফিরুন</router-link>
      </template>
    </div>
  </div>
</template>
