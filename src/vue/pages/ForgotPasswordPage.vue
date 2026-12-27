<script setup lang="ts">
import { ref } from 'vue';
import AuthShell from '../components/AuthShell.vue';
import { useMeta } from '../composables/useMeta';
import { authErrorMessage, requestPasswordReset } from '../composables/useAuth';

const email = ref('');
const busy = ref(false);
const error = ref('');
const notice = ref('');
useMeta(() => ({ title: 'পাসওয়ার্ড পুনরুদ্ধার', path: '/forgot-password', noindex: true }));

async function submit(): Promise<void> {
  error.value = '';
  notice.value = '';
  if (!email.value.trim()) {
    error.value = 'আপনার ইমেইল দিন।';
    return;
  }
  busy.value = true;
  try {
    await requestPasswordReset(email.value);
    notice.value = 'যদি এই ইমেইলে অ্যাকাউন্ট থাকে, তাহলে পাসওয়ার্ড পুনরুদ্ধারের লিংক পাঠানো হয়েছে।';
  } catch (cause) {
    error.value = authErrorMessage(cause);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <AuthShell title="পাসওয়ার্ড পুনরুদ্ধার" subtitle="আপনার ইমেইলে একটি নিরাপদ রিসেট লিংক পাঠানো হবে।">
    <form class="grid gap-4" @submit.prevent="submit">
      <label class="grid gap-1.5 text-sm font-semibold text-ink2">
        <span>ইমেইল</span>
        <input v-model="email" type="email" required autocomplete="email" inputmode="email" placeholder="name@example.com" class="w-full rounded-xl border border-line bg-background px-4 py-3 text-ink outline-none transition placeholder:text-muted focus:border-brand focus:ring-2 focus:ring-brand" />
      </label>
      <p v-if="error" class="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{{ error }}</p>
      <p v-if="notice" class="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700" role="status">{{ notice }}</p>
      <button type="submit" class="nc-btn-primary w-full rounded-xl" :disabled="busy"><i :class="busy ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-envelope'" aria-hidden="true"></i>{{ busy ? 'অপেক্ষা করুন…' : 'রিসেট লিংক পাঠান' }}</button>
    </form>
    <p class="mt-5 text-center text-sm text-muted"><router-link class="font-semibold text-link hover:underline" :to="{ name: 'login' }">← লগইনে ফিরুন</router-link></p>
  </AuthShell>
</template>
