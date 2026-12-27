<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useMeta } from '../composables/useMeta';
import {
  authErrorMessage,
  initializeAuth,
  refreshReaderProfile,
  signOutReader,
  updateReaderProfile,
  useAuth,
} from '../composables/useAuth';

const router = useRouter();
const { user, ready } = useAuth();
const name = ref('');
const busy = ref(false);
const error = ref('');
const message = ref('');
const providerLabel = computed(() => user.value?.provider === 'google' ? 'Google অ্যাকাউন্ট' : 'ইমেইল অ্যাকাউন্ট');
const initial = computed(() => user.value?.name?.trim().charAt(0) || 'প');

useMeta(() => ({ title: 'প্রোফাইল', path: '/profile', noindex: true }));

onMounted(async () => {
  await initializeAuth();
  if (!user.value) {
    await router.replace({ name: 'login', query: { next: '/profile' } });
    return;
  }
  name.value = user.value.name;
  try {
    const refreshed = await refreshReaderProfile();
    if (!refreshed) {
      await router.replace({ name: 'login', query: { next: '/profile' } });
      return;
    }
    name.value = refreshed.name;
  } catch (cause) {
    error.value = authErrorMessage(cause);
  }
});

async function save(): Promise<void> {
  error.value = '';
  message.value = '';
  if (name.value.trim().length < 2) {
    error.value = 'আপনার নাম লিখুন।';
    return;
  }
  busy.value = true;
  try {
    const updated = await updateReaderProfile({ name: name.value });
    name.value = updated.name;
    message.value = 'প্রোফাইল হালনাগাদ হয়েছে।';
  } catch (cause) {
    error.value = authErrorMessage(cause);
  } finally {
    busy.value = false;
  }
}

async function logout(): Promise<void> {
  error.value = '';
  busy.value = true;
  try {
    await signOutReader();
    await router.push('/');
  } catch (cause) {
    error.value = authErrorMessage(cause);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="nc-container-narrow nc-page">
    <div v-if="!ready" class="nc-empty min-h-[50vh]" role="status">
      <i class="fa-solid fa-spinner fa-spin text-3xl text-brand" aria-hidden="true"></i>
      <p>অ্যাকাউন্ট লোড হচ্ছে…</p>
    </div>
    <div v-else-if="!user" class="nc-empty min-h-[50vh]">
      <i class="fa-regular fa-user text-4xl text-brand" aria-hidden="true"></i>
      <h1 class="nc-heading">লগইন প্রয়োজন</h1>
      <router-link class="nc-btn-primary" :to="{ name: 'login', query: { next: '/profile' } }">লগইন করুন</router-link>
    </div>
    <template v-else>
      <header class="nc-panel flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-6">
        <span class="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-full bg-soft text-3xl font-bold text-brand ring-4 ring-soft">
          <img v-if="user.avatarUrl" :src="user.avatarUrl" :alt="user.name" class="h-full w-full object-cover" referrerpolicy="no-referrer" />
          <span v-else>{{ initial }}</span>
        </span>
        <div class="min-w-0 flex-1">
          <h1 class="truncate text-2xl font-extrabold text-ink">{{ user.name }}</h1>
          <p class="truncate text-sm text-muted">{{ user.email }}</p>
          <div class="mt-2 flex flex-wrap gap-2 text-xs">
            <span class="nc-chip"><i :class="user.provider === 'google' ? 'fa-brands fa-google' : 'fa-solid fa-envelope'" aria-hidden="true"></i>{{ providerLabel }}</span>
            <span v-if="user.emailConfirmed" class="nc-chip"><i class="fa-solid fa-circle-check" aria-hidden="true"></i> ইমেইল যাচাই হয়েছে</span>
          </div>
        </div>
        <button type="button" class="nc-btn-secondary shrink-0" :disabled="busy" @click="logout"><i class="fa-solid fa-right-from-bracket" aria-hidden="true"></i> লগআউট</button>
      </header>

      <section class="nc-panel mt-6 p-5 sm:p-6">
        <h2 class="text-xl font-bold text-ink">প্রোফাইল সম্পাদনা</h2>
        <p class="mt-1 text-sm text-muted">আপনার প্রদর্শিত নাম পরিবর্তন করতে পারবেন।</p>
        <form class="mt-5 grid gap-4" @submit.prevent="save">
          <label class="grid gap-1.5 text-sm font-semibold text-ink2">
            <span>নাম</span>
            <input v-model="name" type="text" required maxlength="80" autocomplete="name" class="w-full rounded-xl border border-line bg-background px-4 py-3 text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand" />
          </label>
          <label class="grid gap-1.5 text-sm font-semibold text-ink2">
            <span>ইমেইল</span>
            <input :value="user.email" type="email" disabled class="w-full cursor-not-allowed rounded-xl border border-line bg-soft px-4 py-3 text-muted" />
          </label>
          <p v-if="error" class="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{{ error }}</p>
          <p v-if="message" class="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700" role="status">{{ message }}</p>
          <div class="flex flex-wrap gap-3">
            <button type="submit" class="nc-btn-primary" :disabled="busy"><i :class="busy ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-floppy-disk'" aria-hidden="true"></i> সংরক্ষণ</button>
            <router-link class="nc-btn-secondary" :to="{ name: 'reset-password' }"><i class="fa-solid fa-key" aria-hidden="true"></i> পাসওয়ার্ড বদলান</router-link>
          </div>
        </form>
      </section>

      <div class="mt-6 flex flex-wrap gap-3">
        <router-link class="nc-btn-secondary" to="/blog_submission"><i class="fa-solid fa-feather-pointed" aria-hidden="true"></i> লেখা জমা দিন</router-link>
        <router-link class="nc-btn-secondary" to="/delete-account"><i class="fa-solid fa-user-xmark" aria-hidden="true"></i> অ্যাকাউন্ট মুছুন</router-link>
      </div>
    </template>
  </div>
</template>
