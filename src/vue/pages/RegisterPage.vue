<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AuthShell from '../components/AuthShell.vue';
import GoogleButton from '../components/GoogleButton.vue';
import { useMeta } from '../composables/useMeta';
import {
  authErrorMessage,
  initializeAuth,
  registerReader,
  safeNextPath,
  signInWithGoogle,
  useAuth,
} from '../composables/useAuth';

const route = useRoute();
const router = useRouter();
const { user } = useAuth();
const name = ref('');
const email = ref('');
const password = ref('');
const confirm = ref('');
const terms = ref(false);
const showPassword = ref(false);
const busy = ref(false);
const error = ref('');
const notice = ref('');
const next = computed(() => safeNextPath(route.query.next));

useMeta(() => ({ title: 'নিবন্ধন', path: '/register', noindex: true }));

onMounted(async () => {
  await initializeAuth();
  if (user.value) await router.replace(next.value);
});

async function submit(): Promise<void> {
  error.value = '';
  notice.value = '';
  if (name.value.trim().length < 2) {
    error.value = 'আপনার নাম লিখুন।';
    return;
  }
  if (!email.value.trim()) {
    error.value = 'একটি সঠিক ইমেইল দিন।';
    return;
  }
  if (password.value.length < 8) {
    error.value = 'পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।';
    return;
  }
  if (password.value !== confirm.value) {
    error.value = 'পাসওয়ার্ড দুটি মিলছে না।';
    return;
  }
  if (!terms.value) {
    error.value = 'গোপনীয়তা নীতি মেনে নিতে সম্মত হন।';
    return;
  }

  busy.value = true;
  try {
    const result = await registerReader({ name: name.value, email: email.value, password: password.value });
    if (result.needsConfirmation) {
      notice.value = 'আপনার ইমেইলে একটি যাচাই লিংক পাঠানো হয়েছে। লিংকটি খুলে লগইন করুন।';
      return;
    }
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
  <AuthShell title="নিবন্ধন" subtitle="নতুন পাঠক অ্যাকাউন্ট তৈরি করুন।">
    <GoogleButton label="Google দিয়ে নিবন্ধন করুন" :disabled="busy" @click="google" />
    <div class="my-5 flex items-center gap-3 text-xs text-muted" aria-hidden="true">
      <span class="h-px flex-1 bg-line"></span><span>অথবা</span><span class="h-px flex-1 bg-line"></span>
    </div>

    <form class="grid gap-4" @submit.prevent="submit">
      <label class="grid gap-1.5 text-sm font-semibold text-ink2">
        <span>আপনার নাম</span>
        <input v-model="name" type="text" required maxlength="80" autocomplete="name" placeholder="নিজর নাঙহান লিখিক" class="w-full rounded-xl border border-line bg-background px-4 py-3 text-ink outline-none transition placeholder:text-muted focus:border-brand focus:ring-2 focus:ring-brand" />
      </label>
      <label class="grid gap-1.5 text-sm font-semibold text-ink2">
        <span>ইমেইল</span>
        <input v-model="email" type="email" required autocomplete="email" inputmode="email" placeholder="name@example.com" class="w-full rounded-xl border border-line bg-background px-4 py-3 text-ink outline-none transition placeholder:text-muted focus:border-brand focus:ring-2 focus:ring-brand" />
      </label>
      <div class="grid gap-4 sm:grid-cols-2">
        <label class="grid gap-1.5 text-sm font-semibold text-ink2">
          <span>পাসওয়ার্ড <small class="font-normal text-muted">(৮+ অক্ষর)</small></span>
          <span class="relative block">
            <input v-model="password" :type="showPassword ? 'text' : 'password'" required minlength="8" autocomplete="new-password" class="w-full rounded-xl border border-line bg-background px-4 py-3 pr-12 text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand" />
            <button type="button" class="absolute inset-y-0 right-0 grid w-12 place-items-center text-muted hover:text-brand" :aria-label="showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখান'" :aria-pressed="showPassword" @click="showPassword = !showPassword">
              <i :class="showPassword ? 'fa-regular fa-eye-slash' : 'fa-regular fa-eye'" aria-hidden="true"></i>
            </button>
          </span>
        </label>
        <label class="grid gap-1.5 text-sm font-semibold text-ink2">
          <span>পাসওয়ার্ড আবার</span>
          <input v-model="confirm" :type="showPassword ? 'text' : 'password'" required minlength="8" autocomplete="new-password" class="w-full rounded-xl border border-line bg-background px-4 py-3 text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand" />
        </label>
      </div>
      <label class="flex items-start gap-2 text-sm leading-6 text-muted">
        <input v-model="terms" type="checkbox" class="mt-1.5 h-4 w-4 accent-[var(--accent)]" />
        <span><router-link class="font-semibold text-link hover:underline" to="/privacy-policy">গোপনীয়তা নীতি</router-link> মেনে নিতে আমি সম্মত।</span>
      </label>
      <p v-if="error" class="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{{ error }}</p>
      <p v-if="notice" class="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700" role="status">{{ notice }}</p>
      <button type="submit" class="nc-btn-primary w-full rounded-xl" :disabled="busy">
        <i :class="busy ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-user-plus'" aria-hidden="true"></i>
        {{ busy ? 'অপেক্ষা করুন…' : 'অ্যাকাউন্ট খুলুন' }}
      </button>
    </form>

    <p class="mt-5 text-center text-sm text-muted">
      ইতিমধ্যে অ্যাকাউন্ট আছে?
      <router-link class="font-semibold text-link hover:underline" :to="{ name: 'login', query: next === '/profile' ? {} : { next } }">লগইন করুন</router-link>
    </p>
  </AuthShell>
</template>
