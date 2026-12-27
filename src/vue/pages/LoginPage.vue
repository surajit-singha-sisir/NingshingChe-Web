<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AuthShell from '../components/AuthShell.vue';
import GoogleButton from '../components/GoogleButton.vue';
import { useMeta } from '../composables/useMeta';
import {
  authErrorMessage,
  initializeAuth,
  safeNextPath,
  signInReader,
  signInWithGoogle,
  useAuth,
} from '../composables/useAuth';

const route = useRoute();
const router = useRouter();
const { user } = useAuth();
const email = ref('');
const password = ref('');
const showPassword = ref(false);
const busy = ref(false);
const error = ref('');
const next = computed(() => safeNextPath(route.query.next));

useMeta(() => ({ title: 'লগইন', path: '/login', noindex: true }));

onMounted(async () => {
  await initializeAuth();
  if (user.value) await router.replace(next.value);
});

async function submit(): Promise<void> {
  error.value = '';
  if (!email.value.trim() || !password.value) {
    error.value = 'ইমেইল এবং পাসওয়ার্ড দিন।';
    return;
  }
  busy.value = true;
  try {
    await signInReader(email.value, password.value);
    await router.replace(next.value);
  } catch (cause) {
    error.value = authErrorMessage(cause);
  } finally {
    busy.value = false;
  }
}

async function google(): Promise<void> {
  error.value = '';
  busy.value = true;
  try {
    await signInWithGoogle();
  } catch (cause) {
    error.value = authErrorMessage(cause);
    busy.value = false;
  }
}
</script>

<template>
  <AuthShell title="লগইন" subtitle="আপনার পাঠক অ্যাকাউন্টে প্রবেশ করুন।">
    <GoogleButton :disabled="busy" @click="google" />
    <div class="my-5 flex items-center gap-3 text-xs text-muted" aria-hidden="true">
      <span class="h-px flex-1 bg-line"></span><span>অথবা</span><span class="h-px flex-1 bg-line"></span>
    </div>

    <form class="grid gap-4" @submit.prevent="submit">
      <label class="grid gap-1.5 text-sm font-semibold text-ink2">
        <span>ইমেইল</span>
        <input v-model="email" type="email" required autocomplete="email" inputmode="email" placeholder="name@example.com" class="w-full rounded-xl border border-line bg-background px-4 py-3 text-ink outline-none transition placeholder:text-muted focus:border-brand focus:ring-2 focus:ring-brand" />
      </label>
      <label class="grid gap-1.5 text-sm font-semibold text-ink2">
        <span>পাসওয়ার্ড</span>
        <span class="relative block">
          <input v-model="password" :type="showPassword ? 'text' : 'password'" required autocomplete="current-password" class="w-full rounded-xl border border-line bg-background px-4 py-3 pr-12 text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand" />
          <button type="button" class="absolute inset-y-0 right-0 grid w-12 place-items-center text-muted hover:text-brand" :aria-label="showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখান'" :aria-pressed="showPassword" @click="showPassword = !showPassword">
            <i :class="showPassword ? 'fa-regular fa-eye-slash' : 'fa-regular fa-eye'" aria-hidden="true"></i>
          </button>
        </span>
      </label>
      <div class="flex justify-end">
        <router-link class="text-sm font-semibold text-link hover:underline" :to="{ name: 'forgot-password' }">পাসওয়ার্ড ভুলে গেছেন?</router-link>
      </div>
      <p v-if="error" class="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{{ error }}</p>
      <button type="submit" class="nc-btn-primary w-full rounded-xl" :disabled="busy">
        <i :class="busy ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-right-to-bracket'" aria-hidden="true"></i>
        {{ busy ? 'অপেক্ষা করুন…' : 'লগইন' }}
      </button>
    </form>

    <p class="mt-5 text-center text-sm text-muted">
      অ্যাকাউন্ট নেই?
      <router-link class="font-semibold text-link hover:underline" :to="{ name: 'register', query: next === '/profile' ? {} : { next } }">নতুন অ্যাকাউন্ট খুলুন</router-link>
    </p>
  </AuthShell>
</template>
