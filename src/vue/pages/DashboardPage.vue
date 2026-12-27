<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { initializeAuth, signOutReader, useAuth } from '../composables/useAuth';
import { initializeReaderLibrary, useReaderLibrary } from '../composables/useReaderLibrary';
import { readerApi, type NotificationRpc, type PublicProfileRpc, type SubmissionRpc } from '../readerApi';
import { useMeta } from '../composables/useMeta';
import { bn } from '../../utils';

interface Activity { counts?: { discussions?: number; replies?: number; reactions?: number }; discussions?: unknown[]; replies?: unknown[] }
interface Points { month?: { points?: number }; lifetime?: { points?: number } }
const router = useRouter();
const { user, ready } = useAuth();
const library = useReaderLibrary();
const activity = ref<Activity>({});
const points = ref<Points>({});
const notifications = ref<NotificationRpc[]>([]);
const submissions = ref<SubmissionRpc[]>([]);
const profile = ref<PublicProfileRpc | null>(null);
const loading = ref(false);
const error = ref('');
const savedCount = computed(() => library.saved.value.length);
const historyCount = computed(() => library.history.value.length);
const lovedCount = computed(() => library.loved.value.length);
useMeta(() => ({ title: 'পাঠকের ড্যাশবোর্ড', path: '/my-dashboard', noindex: true }));

async function load(): Promise<void> {
  if (!user.value) return;
  loading.value = true; error.value = '';
  initializeReaderLibrary();
  const id = user.value.id;
  const [forum, score, notes, works, publicProfile] = await Promise.allSettled([
    readerApi.forumActivity(id, 20), readerApi.contributorPoints(id), readerApi.notifications(id),
    readerApi.submissions(id), readerApi.publicProfile(id),
  ]);
  if (forum.status === 'fulfilled') activity.value = forum.value as Activity;
  if (score.status === 'fulfilled') points.value = score.value as Points;
  if (notes.status === 'fulfilled') notifications.value = notes.value;
  if (works.status === 'fulfilled') submissions.value = works.value;
  if (publicProfile.status === 'fulfilled') profile.value = publicProfile.value;
  if ([forum, score, notes, works].every((result) => result.status === 'rejected')) error.value = 'অ্যাকাউন্টের তথ্য এখন লোড হচ্ছে না। পরে আবার চেষ্টা করুন।';
  loading.value = false;
}
onMounted(async () => {
  await initializeAuth();
  initializeReaderLibrary();
  if (user.value) await load();
});
async function markRead(): Promise<void> {
  if (!user.value) return;
  try { await readerApi.markNotificationsRead(user.value.id); notifications.value = notifications.value.map((item) => ({ ...item, is_read: true })); }
  catch { error.value = 'নোটিফিকেশন পড়া হিসেবে চিহ্নিত করা যায়নি।'; }
}
async function logout(): Promise<void> { await signOutReader(); await router.push('/'); }
</script>

<template>
  <div class="nc-container nc-page">
    <div v-if="!ready" class="nc-empty min-h-[50vh]"><i class="fa-solid fa-spinner fa-spin text-3xl text-brand" aria-hidden="true"></i><p>অ্যাকাউন্ট লোড হচ্ছে…</p></div>
    <div v-else-if="!user" class="nc-empty min-h-[50vh]"><i class="fa-regular fa-user text-4xl text-brand" aria-hidden="true"></i><h1 class="text-2xl font-bold text-ink">পাঠকের ড্যাশবোর্ড</h1><p>আপনার সংরক্ষণ, অবদান ও নোটিফিকেশন দেখতে লগইন করুন।</p><router-link class="nc-btn-primary" :to="{ name: 'login', query: { next: '/my-dashboard' } }">লগইন করুন</router-link></div>
    <template v-else>
      <header class="flex flex-col gap-5 rounded-2xl border border-line bg-surface p-5 sm:flex-row sm:items-center sm:p-6">
        <img v-if="user.avatarUrl" :src="user.avatarUrl" :alt="user.name" class="h-20 w-20 rounded-full object-cover" referrerpolicy="no-referrer" /><span v-else class="grid h-20 w-20 place-items-center rounded-full bg-soft text-3xl font-bold text-brand">{{ user.name.charAt(0) }}</span>
        <div class="min-w-0 flex-1"><p class="text-xs font-bold uppercase tracking-wider text-brand">পাঠকের ড্যাশবোর্ড</p><h1 class="mt-1 truncate text-2xl font-extrabold text-ink sm:text-3xl">{{ user.name }}</h1><p class="truncate text-sm text-muted">{{ user.email }}</p><router-link v-if="profile" :to="`/reader/${user.id}`" class="mt-2 inline-flex text-sm font-semibold text-brand">পাবলিক প্রোফাইল দেখুন <i class="fa-solid fa-arrow-right ml-1 text-xs" aria-hidden="true"></i></router-link></div>
        <div class="flex flex-wrap gap-2"><router-link class="nc-btn-secondary" to="/profile">প্রোফাইল</router-link><button type="button" class="nc-btn-secondary" @click="logout"><i class="fa-solid fa-right-from-bracket" aria-hidden="true"></i> লগআউট</button></div>
      </header>
      <p v-if="error" class="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-700" role="alert">{{ error }}</p>
      <div v-if="loading" class="mt-6 flex items-center gap-3 text-muted" role="status"><i class="fa-solid fa-spinner fa-spin text-brand" aria-hidden="true"></i> অবদান ও নোটিফিকেশন লোড হচ্ছে…</div>

      <section class="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <router-link to="/saved" class="rounded-2xl border border-line bg-surface p-4 transition hover:border-brand"><p class="text-3xl font-bold text-brand">{{ bn(savedCount) }}</p><p class="mt-1 text-sm font-semibold text-ink">সংরক্ষিত</p><p class="mt-1 text-xs text-muted">আপনার সংগ্রহ</p></router-link>
        <router-link to="/history" class="rounded-2xl border border-line bg-surface p-4 transition hover:border-brand"><p class="text-3xl font-bold text-brand">{{ bn(historyCount) }}</p><p class="mt-1 text-sm font-semibold text-ink">পঠনের ইতিহাস</p><p class="mt-1 text-xs text-muted">ফিরে পড়ুন</p></router-link>
        <router-link to="/music" class="rounded-2xl border border-line bg-surface p-4 transition hover:border-brand"><p class="text-3xl font-bold text-brand">{{ bn(lovedCount) }}</p><p class="mt-1 text-sm font-semibold text-ink">পছন্দের গান</p><p class="mt-1 text-xs text-muted">সঙ্গীত সংগ্রহ</p></router-link>
        <div class="rounded-2xl border border-line bg-surface p-4"><p class="text-3xl font-bold text-brand">{{ bn(points.lifetime?.points || 0) }}</p><p class="mt-1 text-sm font-semibold text-ink">মোট পয়েন্ট</p><p class="mt-1 text-xs text-muted">এই মাস: {{ bn(points.month?.points || 0) }}</p></div>
      </section>

      <div class="mt-6 grid gap-5 lg:grid-cols-2">
        <section class="rounded-2xl border border-line bg-surface p-5"><div class="flex items-center justify-between gap-3"><h2 class="text-xl font-bold text-ink"><i class="fa-regular fa-comments mr-2 text-brand" aria-hidden="true"></i>ফোরাম অবদান</h2><router-link to="/forum" class="text-sm font-semibold text-brand">ফোরাম</router-link></div><div class="mt-4 grid grid-cols-3 gap-2 text-center"><div class="rounded-xl bg-soft p-3"><p class="text-2xl font-bold text-brand">{{ bn(activity.counts?.discussions || 0) }}</p><p class="text-xs text-muted">আলোচনা</p></div><div class="rounded-xl bg-soft p-3"><p class="text-2xl font-bold text-brand">{{ bn(activity.counts?.replies || 0) }}</p><p class="text-xs text-muted">উত্তর</p></div><div class="rounded-xl bg-soft p-3"><p class="text-2xl font-bold text-brand">{{ bn(activity.counts?.reactions || 0) }}</p><p class="text-xs text-muted">প্রতিক্রিয়া</p></div></div></section>
        <section class="rounded-2xl border border-line bg-surface p-5"><div class="flex items-center justify-between gap-3"><h2 class="text-xl font-bold text-ink"><i class="fa-regular fa-bell mr-2 text-brand" aria-hidden="true"></i>নোটিফিকেশন</h2><button v-if="notifications.some((item) => !item.is_read)" type="button" class="text-sm font-semibold text-brand" @click="markRead">সব পড়া</button></div><ul v-if="notifications.length" class="mt-4 grid gap-3"><li v-for="note in notifications.slice(0, 5)" :key="note.id" class="border-b border-line pb-3 last:border-0"><p class="flex items-center gap-2 font-semibold text-ink"><span v-if="!note.is_read" class="h-2 w-2 rounded-full bg-brand"></span>{{ note.title || 'নোটিফিকেশন' }}</p><p class="mt-1 line-clamp-2 text-sm text-muted">{{ note.body }}</p></li></ul><p v-else class="mt-4 text-sm text-muted">এখনো কোনো নোটিফিকেশন নেই।</p></section>
      </div>

      <section class="mt-5 rounded-2xl border border-line bg-surface p-5"><div class="flex items-center justify-between"><h2 class="text-xl font-bold text-ink"><i class="fa-solid fa-feather-pointed mr-2 text-brand" aria-hidden="true"></i>জমা দেওয়া লেখা</h2><router-link to="/blog_submission" class="text-sm font-semibold text-brand">নতুন জমা</router-link></div><ul v-if="submissions.length" class="mt-4 grid gap-3"><li v-for="work in submissions" :key="work.id" class="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3 last:border-0"><div><p class="font-semibold text-ink">{{ work.content_title || work.title || 'শিরোনামহীন লেখা' }}</p><p class="mt-1 text-xs text-muted">{{ new Date(work.created_at).toLocaleDateString('bn-BD') }}</p></div><span class="rounded-full bg-soft px-3 py-1 text-xs font-semibold text-brand">{{ work.status || 'পর্যালোচনা' }}</span></li></ul><p v-else class="mt-4 text-sm text-muted">এখনো কোনো লেখা জমা হয়নি।</p></section>

      <div class="mt-6 flex flex-wrap gap-3"><router-link class="nc-btn-primary" to="/settings"><i class="fa-solid fa-sliders" aria-hidden="true"></i> সেটিংস</router-link><router-link class="nc-btn-secondary" to="/contributors"><i class="fa-solid fa-award" aria-hidden="true"></i> অবদানকারী</router-link><router-link class="nc-btn-secondary" to="/admin"><i class="fa-solid fa-shield-halved" aria-hidden="true"></i> স্টাফ কোষাধ্যক্ষ (আলাদা লগইন)</router-link></div>
    </template>
  </div>
</template>
