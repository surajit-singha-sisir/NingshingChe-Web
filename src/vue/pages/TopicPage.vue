<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AsyncState from '../components/AsyncState.vue';
import { api } from '../api';
import { useAsync } from '../composables/useAsync';
import { useMeta } from '../composables/useMeta';
import { initializeAuth, useAuth } from '../composables/useAuth';
import { readerApi, type ForumDiscussionRpc, type ForumReplyRpc, type ForumThreadRpc } from '../readerApi';
import { sanitizeHtml } from '../../sanitize';
import { bn, img } from '../../utils';
import { textExcerpt } from '../../meta';

const route = useRoute();
const router = useRouter();
const id = computed(() => String(route.params.id ?? ''));
const { data, status, error, reload } = useAsync(() => api.topic(id.value), [id]);
useMeta(() => ({
  title: data.value?.title ?? 'আলোচনা',
  description: data.value?.excerpt || textExcerpt(data.value?.body),
  image: data.value?.image || thread.value?.discussion?.cover_image_url || undefined,
  path: route.path,
}));
const { user } = useAuth();
const thread = ref<ForumThreadRpc | null>(null);
const replyBody = ref('');
const parentId = ref('');
const answerOrder = ref<'recent' | 'top'>('recent');
const busy = ref(false);
const formError = ref('');
const replyInput = ref<HTMLTextAreaElement | null>(null);

interface ReplyView {
  id: string; body: string; author: string; official: boolean; createdAt: string; parentId: string; date: string;
  likes: number; dislikes: number; agrees: number; myReaction: string; isMine: boolean; isDeleted: boolean; authorId: string;
}
function mapReply(reply: ForumReplyRpc): ReplyView {
  return { id: reply.id || '', body: reply.body || '', author: reply.author_name || 'পাঠক', official: Boolean(reply.is_official), createdAt: reply.created_at || '', parentId: reply.parent_id || '', date: reply.created_at || '', likes: reply.like_count || 0, dislikes: reply.dislike_count || 0, agrees: reply.agree_count || 0, myReaction: reply.my_reaction || '', isMine: Boolean(reply.is_mine), isDeleted: Boolean(reply.is_deleted), authorId: reply.author_id || '' };
}
const replies = computed<ReplyView[]>(() => thread.value?.replies ? thread.value.replies.map(mapReply) : (data.value?.replies ?? []).map((reply) => ({ ...reply, likes: 0, dislikes: 0, agrees: 0, myReaction: '', isMine: false, isDeleted: false, authorId: '' })));
const discussion = computed(() => {
  const remote = thread.value?.discussion as ForumDiscussionRpc | null | undefined;
  if (remote) return { id: remote.id || id.value, title: remote.title || 'আলোচনা', body: remote.body || '', author: remote.author_name || 'পাঠক', official: Boolean(remote.is_official), views: remote.views_count || 0, createdAt: remote.created_at || '', image: remote.cover_image_url || '', category: remote.category_title || '' };
  if (data.value) return { ...data.value, image: '', category: '' };
  return null;
});
const body = computed(() => sanitizeHtml(discussion.value?.body || ''));
const topLevel = computed(() => replies.value.filter((reply) => !reply.parentId && !reply.isDeleted).sort((a, b) => answerOrder.value === 'top' ? (b.likes + b.agrees) - (a.likes + a.agrees) : a.createdAt.localeCompare(b.createdAt)));
function under(parent: string): ReplyView[] { return replies.value.filter((reply) => reply.parentId === parent && !reply.isDeleted).sort((a, b) => a.createdAt.localeCompare(b.createdAt)); }
function replyHtml(value: string): string { return sanitizeHtml(value); }
async function loadThread(): Promise<void> {
  try { thread.value = await readerApi.forumDiscussion(id.value, false); }
  catch { /* the SSR thread remains usable if the RPC is unavailable */ }
}
onMounted(() => {
  void initializeAuth();
  void loadThread();
  void readerApi.recordView('forum', id.value).catch(() => {});
});
async function submitReply(): Promise<void> {
  formError.value = '';
  if (!user.value) { await router.push({ name: 'login', query: { next: route.fullPath } }); return; }
  if (replyBody.value.trim().length < 2) { formError.value = 'উত্তর লিখুন।'; return; }
  busy.value = true;
  try {
    await readerApi.reply(id.value, replyBody.value.trim(), parentId.value || undefined);
    replyBody.value = ''; parentId.value = ''; await loadThread();
  } catch { formError.value = 'উত্তর জমা দেওয়া যায়নি। আবার চেষ্টা করুন।'; }
  finally { busy.value = false; }
}
async function react(reply: ReplyView, kind: 'like' | 'dislike' | 'agree'): Promise<void> {
  if (!user.value) { await router.push({ name: 'login', query: { next: route.fullPath } }); return; }
  try { await readerApi.react(reply.id, kind); await loadThread(); }
  catch { formError.value = 'প্রতিক্রিয়া সংরক্ষণ করা যায়নি।'; }
}
async function edit(reply: ReplyView): Promise<void> {
  const next = window.prompt('উত্তর সম্পাদনা করুন', reply.body);
  if (next === null || !next.trim()) return;
  try { await readerApi.editReply(reply.id, next.trim()); await loadThread(); }
  catch { formError.value = 'উত্তর সম্পাদনা করা যায়নি।'; }
}
async function remove(reply: ReplyView): Promise<void> {
  if (!window.confirm('এই উত্তর মুছে ফেলবেন?')) return;
  try { await readerApi.deleteReply(reply.id); await loadThread(); }
  catch { formError.value = 'উত্তর মোছা যায়নি।'; }
}
async function answerTo(reply: ReplyView): Promise<void> {
  parentId.value = reply.parentId || reply.id;
  await nextTick(); replyInput.value?.focus();
}
</script>

<template>
  <div class="nc-container nc-page">
    <router-link class="mb-5 inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-link transition hover:underline" to="/forum"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> ফোরামে ফিরুন</router-link>
    <AsyncState :status="status" :error="error" variant="topic" @retry="reload">
      <article v-if="discussion" class="mx-auto max-w-[78ch]">
        <header class="mb-6 grid gap-3">
          <p v-if="discussion.category" class="text-xs font-bold uppercase tracking-wider text-brand">{{ discussion.category }}</p>
          <h1 class="text-3xl font-extrabold leading-tight text-ink sm:text-4xl">{{ discussion.title }}</h1>
          <img v-if="discussion.image" :src="img(discussion.image, 1200)" :alt="discussion.title" class="max-h-96 w-full rounded-2xl object-cover" />
          <div class="flex flex-wrap gap-x-4 gap-y-2 border-y border-line py-3 text-sm text-muted"><span>{{ discussion.author }}</span><span v-if="discussion.official" class="text-brand"><i class="fa-solid fa-circle-check mr-1" aria-hidden="true"></i> সরকারি</span><span>{{ bn(replies.length) }} উত্তর</span><span>{{ bn(discussion.views) }} পাঠ</span></div>
        </header>
        <div class="article__body text-ink2" v-html="body"></div>
      </article>

      <section class="mx-auto mt-10 max-w-[78ch] border-t border-line pt-8">
        <div class="flex flex-wrap items-center justify-between gap-3"><h2 class="text-2xl font-bold text-ink">উত্তরসমূহ</h2><div class="flex gap-2"><button type="button" :class="['rounded-full px-3 py-1.5 text-xs font-semibold', answerOrder === 'top' ? 'bg-brand text-accentink' : 'bg-soft text-ink2']" @click="answerOrder = 'top'">শীর্ষ</button><button type="button" :class="['rounded-full px-3 py-1.5 text-xs font-semibold', answerOrder === 'recent' ? 'bg-brand text-accentink' : 'bg-soft text-ink2']" @click="answerOrder = 'recent'">সাম্প্রতিক</button></div></div>
        <p v-if="formError" class="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">{{ formError }}</p>
        <ul v-if="topLevel.length" class="mt-5 grid gap-4">
          <li v-for="reply in topLevel" :key="reply.id" class="rounded-2xl border border-line bg-surface p-4">
            <div class="flex gap-3"><span class="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-soft font-bold text-brand">{{ reply.author.slice(0, 1) }}</span><div class="min-w-0 flex-1"><p class="flex flex-wrap items-baseline gap-2 font-bold text-ink">{{ reply.author }}<i v-if="reply.official" class="fa-solid fa-circle-check text-brand" aria-label="সরকারি"></i><span class="text-xs font-normal text-muted">{{ reply.date }}</span></p><p v-if="!reply.isDeleted" class="mt-2 whitespace-pre-wrap text-sm leading-7 text-ink2">{{ reply.body }}</p><p v-else class="mt-2 text-sm italic text-muted">এই উত্তর মুছে ফেলা হয়েছে।</p>
              <div v-if="!reply.isDeleted" class="mt-3 flex flex-wrap items-center gap-2 text-xs">
                <button type="button" :class="['inline-flex min-h-9 items-center gap-1 rounded-full px-3', reply.myReaction === 'like' ? 'bg-brand text-accentink' : 'bg-soft text-ink2']" @click="react(reply, 'like')"><i class="fa-regular fa-thumbs-up" aria-hidden="true"></i>{{ bn(reply.likes) }}</button>
                <button type="button" :class="['inline-flex min-h-9 items-center gap-1 rounded-full px-3', reply.myReaction === 'agree' ? 'bg-brand text-accentink' : 'bg-soft text-ink2']" @click="react(reply, 'agree')"><i class="fa-regular fa-face-smile" aria-hidden="true"></i>{{ bn(reply.agrees) }}</button>
                <button type="button" :class="['inline-flex min-h-9 items-center gap-1 rounded-full px-3', reply.myReaction === 'dislike' ? 'bg-brand text-accentink' : 'bg-soft text-ink2']" @click="react(reply, 'dislike')"><i class="fa-regular fa-thumbs-down" aria-hidden="true"></i>{{ bn(reply.dislikes) }}</button>
                <button type="button" class="inline-flex min-h-9 items-center gap-1 px-2 font-semibold text-brand" @click="answerTo(reply)"><i class="fa-solid fa-reply" aria-hidden="true"></i> উত্তর</button>
                <template v-if="reply.isMine"><button type="button" class="px-2 text-muted hover:text-brand" @click="edit(reply)">সম্পাদনা</button><button type="button" class="px-2 text-muted hover:text-red-600" @click="remove(reply)">মুছে ফেলুন</button></template>
              </div>
              <ul v-if="under(reply.id).length" class="mt-4 grid gap-3 border-l-2 border-line pl-4"><li v-for="child in under(reply.id)" :key="child.id" class="rounded-xl bg-soft p-3"><p class="text-sm font-bold text-ink">{{ child.author }} <span class="font-normal text-muted">{{ child.date }}</span></p><p class="mt-1 whitespace-pre-wrap text-sm leading-6 text-ink2">{{ child.body }}</p><div class="mt-2 flex gap-2 text-xs"><button type="button" class="text-brand" @click="react(child, 'like')">পছন্দ {{ bn(child.likes) }}</button><button v-if="child.isMine" type="button" class="text-muted" @click="edit(child)">সম্পাদনা</button><button v-if="child.isMine" type="button" class="text-muted" @click="remove(child)">মুছুন</button></div></li></ul>
            </div></div>
          </li>
        </ul>
        <p v-else class="nc-empty mt-5"><i class="fa-regular fa-comment text-2xl" aria-hidden="true"></i><span>এখনো কোনো উত্তর নেই।</span></p>

        <form class="mt-6 rounded-2xl border border-line bg-surface p-4" @submit.prevent="submitReply">
          <p v-if="parentId" class="mb-3 flex items-center justify-between rounded-xl bg-soft p-3 text-sm text-ink2"><span>এই উত্তরের জবাবে লিখছেন</span><button type="button" class="font-semibold text-brand" @click="parentId = ''">বাতিল</button></p>
          <label for="forum-reply" class="text-sm font-semibold text-ink">আপনার উত্তর</label><textarea id="forum-reply" ref="replyInput" v-model="replyBody" rows="4" maxlength="10000" class="mt-2 w-full rounded-xl border border-line bg-background p-3 text-ink outline-none focus:border-brand" placeholder="উত্তর লিখুন…"></textarea>
          <div class="mt-3 flex flex-wrap items-center gap-3"><button type="submit" class="nc-btn-primary" :disabled="busy"><i :class="busy ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-paper-plane'" aria-hidden="true"></i> উত্তর দিন</button><router-link v-if="!user" class="text-sm font-semibold text-brand" :to="{ name: 'login', query: { next: route.fullPath } }">উত্তর দিতে লগইন করুন</router-link></div>
        </form>
      </section>
    </AsyncState>
  </div>
</template>
