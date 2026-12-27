<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import AuthShell from '../components/AuthShell.vue';
import { useMeta } from '../composables/useMeta';
import { authErrorMessage, initializeAuth, updateReaderPassword, useAuth } from '../composables/useAuth';

const { user, ready } = useAuth();
const password = ref('');
const confirm = ref('');
const busy = ref(false);
const error = ref('');
const message = ref('');
useMeta(() => ({ title: 'নতুন পাসওয়ার্ড', path: '/reset-password', noindex: true }));

onMounted(async () => {
  await initializeAuth();
});

async function submit(): Promise<void> {
  error.value = '';
  message.value = '';
  if (password.value.length < 8) {
    error.value = 'পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।';
    return;
  }
  if (password.value !== confirm.value) {
    error.value = 'পাসওয়ার্ড দুটি মিলছে না।';
    return;
  }
  if (!user.value) {
    error.value = 'এই লিংকটি অবৈধ বা মেয়াদ শেষ হয়ে গেছে। নতুন রিসেট লিংক চান।';
    return;
  }
  busy.value = true;
  try {
    await updateReaderPassword(password.value);
    message.value = 'পাসওয়ার্ড পরিবর্তন হয়েছে। এখন নতুন পাসওয়ার্ড দিয়ে লগইন করতে পারবেন।';
    password.value = '';
    confirm.value = '';
  } catch (cause) {
    error.value = authErrorMessage(cause);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <AuthShell title="নতুন পাসওয়ার্ড" subtitle="আপনার অ্যাকাউন্টের জন্য একটি নতুন পাসওয়ার্ড সেট করুন।">
    <div v-if="!ready" class="grid place-items-center py-8 text-muted" role="status"><i class="fa-solid fa-spinner fa-spin mr-2 text-brand" aria-hidden="true"></i> লিঙ্ক যাচাই করা হচ্ছে…</div>
    <div v-else-if="!user && !message" class="grid gap-4 text-center">
      <i class="fa-solid fa-link-slash text-4xl text-brand" aria-hidden="true"></i>
      <p class="text-sm leading-6 text-muted">এই রিসেট লিংকটি অবৈধ, ব্যবহৃত হয়ে গেছে অথবা মেয়াদ শেষ হয়ে গেছে।</p>
      <router-link class="nc-btn-primary mx-auto" :to="{ name: 'forgot-password' }">নতুন লিংক চান</router-link>
    </div>
    <form v-else class="grid gap-4" @submit.prevent="submit">
      <label class="grid gap-1.5 text-sm font-semibold text-ink2"><span>নতুন পাসওয়ার্ড</span><input v-model="password" type="password" required minlength="8" autocomplete="new-password" class="w-full rounded-xl border border-line bg-background px-4 py-3 text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand" /></label>
      <label class="grid gap-1.5 text-sm font-semibold text-ink2"><span>পাসওয়ার্ড আবার</span><input v-model="confirm" type="password" required minlength="8" autocomplete="new-password" class="w-full rounded-xl border border-line bg-background px-4 py-3 text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand" /></label>
      <p v-if="error" class="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{{ error }}</p>
      <p v-if="message" class="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700" role="status">{{ message }}</p>
      <button v-if="user" type="submit" class="nc-btn-primary w-full rounded-xl" :disabled="busy"><i :class="busy ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-key'" aria-hidden="true"></i>{{ busy ? 'সংরক্ষণ হচ্ছে…' : 'পাসওয়ার্ড সংরক্ষণ' }}</button>
      <router-link v-if="message" class="nc-btn-secondary w-full" :to="{ name: 'profile' }">প্রোফাইলে যান</router-link>
    </form>
    <p class="mt-5 text-center text-sm text-muted"><router-link class="font-semibold text-link hover:underline" :to="{ name: 'login' }">← লগইনে ফিরুন</router-link></p>
  </AuthShell>
</template>
