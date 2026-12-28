<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AsyncState from '../components/AsyncState.vue';
import ArticleCard from '../components/ArticleCard.vue';
import InlineCarousel from '../components/InlineCarousel.vue';
import { api } from '../api';
import { useAsync } from '../composables/useAsync';
import { useMeta } from '../composables/useMeta';
import { initializeAuth, useAuth } from '../composables/useAuth';
import { initializeReaderLibrary, useReaderLibrary } from '../composables/useReaderLibrary';
import { initializeReaderSettings, useReaderSettings } from '../composables/useReaderSettings';
import { readerApi } from '../readerApi';
import { sanitizeHtml } from '../../sanitize';
import { bn, img, toast } from '../../utils';
import type { Article, Comment } from '../types';

const route = useRoute();
const router = useRouter();
const slug = computed(() => decodeURIComponent(String(route.params.slug ?? '')));
const { data, status, error, reload } = useAsync(() => api.article(slug.value), [slug]);
const comments = ref<Comment[]>([]);
const related = ref<Article[]>([]);
const library = useReaderLibrary();
const settings = useReaderSettings();
const { user } = useAuth();
const commentText = ref('');
const commentBusy = ref(false);
const commentMessage = ref('');
const commentError = ref('');
let mounted = false;

const html = computed(() => sanitizeHtml(data.value?.content ?? ''));
const loaded = computed(() => status.value === 'ready' && Boolean(data.value));
const saved = computed(() => data.value ? library.isSaved('article', data.value.id) : false);
const socialTitle = computed(() => {
  const article = data.value;
  if (!article?.title) return undefined;
  return article.author ? `${article.title} - ${article.author}` : article.title;
});

useMeta(() => ({
  title: data.value?.title ?? '', socialTitle: socialTitle.value, description: data.value?.seoDescription || data.value?.excerpt || '',
  image: data.value?.image || undefined, path: data.value?.path ?? route.path, type: 'article', publishedTime: data.value?.iso,
}));

function historyItem(article: Article) {
  return { kind: 'article' as const, id: article.id, title: article.title, path: article.path, image: article.image, meta: `${article.author} · ${article.category}`, date: new Date().toISOString() };
}
function commentPlainText(value: unknown): string {
  return String(value || '').replace(/<[^>]*>/g, '').trim();
}
async function refreshComments(): Promise<void> {
  if (!data.value) return;
  try {
    const rows = await readerApi.comments(data.value.id);
    const previous = new Map(comments.value.map((comment) => [comment.id, comment]));
    comments.value = rows.map((row) => {
      const old = previous.get(row.id);
      const deleted = row.status === 'Deleted';
      const date = old?.date || (row.created_at && !Number.isNaN(Date.parse(row.created_at))
        ? new Date(row.created_at).toLocaleDateString('bn-BD') : '');
      return {
        id: row.id,
        name: old?.name || row.name || 'অতিথি',
        text: deleted ? '' : old?.text || commentPlainText(row.content),
        date,
        picture: old?.picture || row.avatar_url || '',
        address: old?.address || row.address || '',
        userId: row.user_id || '', status: row.status || '', deleted,
      };
    });
  } catch { /* the public SSR comment list remains usable offline */ }
}
watch(data, async (article) => {
  if (!article) return;
  if (mounted) library.addHistory(historyItem(article));
  comments.value = await api.comments(article.id).catch(() => []);
  const list = await api.articles({ category: article.category, limit: 4 }).catch(() => null);
  related.value = (list?.items ?? []).filter((item) => item.id !== article.id).slice(0, 3);
  if (mounted) void refreshComments();
}, { immediate: true });
watch(user, () => { if (mounted) void refreshComments(); });

onMounted(() => {
  mounted = true;
  initializeReaderLibrary(); initializeReaderSettings(); void initializeAuth();
  if (data.value) {
    library.addHistory(historyItem(data.value));
    void refreshComments();
    void readerApi.recordView('blog', data.value.id).catch(() => {});
  }
});

function toggleSave(): void {
  if (!data.value) return;
  const added = library.toggleSaved(historyItem(data.value));
  toast(added ? 'লেখা সংরক্ষিত হয়েছে' : 'সংরক্ষণ সরানো হয়েছে');
}
function changeFont(delta: number): void { settings.setFontScale(settings.fontScale.value + delta); }
function printPage(): void { window.print(); }
async function copyLink(): Promise<void> {
  try { await navigator.clipboard.writeText(location.href); toast('লিংক কপি করা হয়েছে'); }
  catch { window.prompt('লিংক', location.href); }
}
async function submitComment(): Promise<void> {
  commentError.value = ''; commentMessage.value = '';
  if (!user.value) { await router.push({ name: 'login', query: { next: route.fullPath } }); return; }
  if (commentText.value.trim().length < 2) { commentError.value = 'মন্তব্য লিখুন।'; return; }
  commentBusy.value = true;
  try {
    await readerApi.submitComment({ blogId: data.value!.id, blogTitle: data.value!.title, name: user.value.name, email: user.value.email, content: commentText.value.trim(), avatarUrl: user.value.avatarUrl, userId: user.value.id });
    commentText.value = '';
    commentMessage.value = 'মন্তব্য পর্যালোচনার জন্য জমা হয়েছে। অনুমোদনের পর দেখা যাবে।';
  } catch { commentError.value = 'মন্তব্য জমা দেওয়া যায়নি। আবার চেষ্টা করুন।'; }
  finally { commentBusy.value = false; }
}
async function removeComment(comment: Comment): Promise<void> {
  if (!user.value || comment.userId !== user.value.id || comment.deleted) return;
  if (!window.confirm('এই মন্তব্য মুছে ফেলবেন?')) return;
  commentError.value = ''; commentMessage.value = ''; commentBusy.value = true;
  try {
    const result = await readerApi.deleteComment(comment.id);
    if (!result?.id) throw new Error('Comment was not removed');
    comments.value = comments.value.map((item) => item.id === comment.id
      ? { ...item, text: '', status: 'Deleted', deleted: true }
      : item);
    commentMessage.value = 'মন্তব্য মুছে ফেলা হয়েছে।';
  } catch { commentError.value = 'মন্তব্য মোছা যায়নি। আবার চেষ্টা করুন।'; }
  finally { commentBusy.value = false; }
}
</script>

<template>
  <div class="nc-container nc-page">
    <AsyncState :status="status" :error="error" variant="article" @retry="reload">
      <article v-if="loaded && data" class="article-reading mx-auto">
        <header class="mb-6 grid gap-3">
          <router-link v-if="data.category" class="w-fit text-xs font-bold uppercase tracking-wider text-brand" :to="`/category/${encodeURIComponent(data.category)}`">{{ data.category }}</router-link>
          <h1 class="text-3xl font-extrabold leading-tight text-ink sm:text-4xl lg:text-5xl">{{ data.title }}</h1>
          <p v-if="data.subtitle" class="text-base leading-7 text-muted sm:text-lg">{{ data.subtitle }}</p>
          <div class="flex flex-wrap gap-x-4 gap-y-2 border-y border-line py-3 text-sm text-muted"><router-link v-if="data.author" class="font-semibold text-link transition hover:underline" :to="`/author/${encodeURIComponent(data.author)}`">{{ data.author }}</router-link><span v-else>নিংশিং চে</span><span>{{ data.date }}</span><span>{{ bn(data.minutes) }} মিনিট পাঠ</span><span v-if="data.views">{{ bn(data.views) }} পাঠ</span></div>
          <div class="flex flex-wrap gap-2">
            <button type="button" class="nc-icon-button" :aria-label="saved ? 'সংরক্ষণ সরান' : 'লেখা সংরক্ষণ'" :aria-pressed="saved" @click="toggleSave"><i :class="saved ? 'fa-solid fa-bookmark text-brand' : 'fa-regular fa-bookmark'" aria-hidden="true"></i></button>
            <button type="button" class="nc-icon-button" aria-label="লেখা ছোট করুন" @click="changeFont(-0.1)"><i class="fa-solid fa-minus" aria-hidden="true"></i></button>
            <button type="button" class="nc-icon-button" aria-label="লেখা বড় করুন" @click="changeFont(0.1)"><i class="fa-solid fa-plus" aria-hidden="true"></i></button>
            <button type="button" class="nc-icon-button" aria-label="লিংক কপি করুন" @click="copyLink"><i class="fa-solid fa-link" aria-hidden="true"></i></button>
            <button type="button" class="nc-icon-button" aria-label="প্রিন্ট" @click="printPage"><i class="fa-solid fa-print" aria-hidden="true"></i></button>
          </div>
        </header>
        <img v-if="data.image" class="h-auto w-full rounded-2xl object-cover" :src="img(data.image, 1200)" :alt="data.title" width="1200" height="630" decoding="async" />
        <div class="article__body mt-6 leading-8 text-ink2" v-html="html"></div>
        <div v-if="data.tags.length" class="mt-6 flex flex-wrap gap-2"><router-link v-for="tag in data.tags" :key="tag" class="nc-chip" :to="`/tag/${encodeURIComponent(tag)}`">#{{ tag }}</router-link></div>
      </article>

      <section v-if="loaded" class="article-reading mx-auto mt-10 border-t border-line pt-8">
        <h2 class="mb-5 text-2xl font-bold text-ink"><i class="fa-regular fa-comments mr-2 text-brand" aria-hidden="true"></i>মন্তব্য ({{ bn(comments.length) }})</h2>
        <form class="mb-6 rounded-2xl border border-line bg-surface p-4" @submit.prevent="submitComment">
          <label for="article-comment" class="text-sm font-semibold text-ink">আপনার মন্তব্য</label>
          <textarea id="article-comment" v-model="commentText" rows="4" maxlength="4000" class="mt-2 w-full rounded-xl border border-line bg-background p-3 text-ink outline-none focus:border-brand" placeholder="মতামত লিখুন…"></textarea>
          <p v-if="commentError" class="mt-2 text-sm text-red-600" role="alert">{{ commentError }}</p><p v-if="commentMessage" class="mt-2 text-sm text-green-700" role="status">{{ commentMessage }}</p>
          <div class="mt-3 flex flex-wrap items-center gap-3"><button type="submit" class="nc-btn-primary" :disabled="commentBusy"><i :class="commentBusy ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-paper-plane'" aria-hidden="true"></i> জমা দিন</button><router-link v-if="!user" class="text-sm font-semibold text-brand" :to="{ name: 'login', query: { next: route.fullPath } }">মন্তব্য করতে লগইন করুন</router-link></div>
        </form>
        <ul v-if="comments.length" class="grid gap-4"><li v-for="comment in comments" :key="comment.id" class="flex gap-3 rounded-xl border border-line bg-surface p-4"><span class="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-soft font-bold text-brand">{{ comment.name.slice(0, 1) }}</span><div class="min-w-0 flex-1"><p class="flex flex-wrap items-baseline gap-2 font-bold text-ink">{{ comment.name }} <span class="text-xs font-normal text-muted">{{ comment.date }}</span></p><p v-if="comment.deleted" class="mt-1 text-sm italic text-muted">এই মন্তব্য মুছে ফেলা হয়েছে।</p><p v-else class="mt-1 text-sm leading-7 text-ink2">{{ comment.text }}</p><button v-if="user && comment.userId === user.id && !comment.deleted" type="button" class="mt-2 min-h-9 text-xs font-semibold text-red-600 disabled:opacity-50" :disabled="commentBusy" @click="removeComment(comment)">মন্তব্য মুছুন</button></div></li></ul>
        <p v-else class="nc-empty"><i class="fa-regular fa-comment text-2xl" aria-hidden="true"></i><span>এখনো কোনো মন্তব্য নেই।</span></p>
      </section>

      <section v-if="related.length" class="mt-10"><h2 class="mb-5 border-b border-line pb-3 text-2xl font-bold text-ink">একই বিভাগে</h2><InlineCarousel :items="related" label="একই বিভাগে" :max-slides="3"><ArticleCard v-for="article in related" :key="article.id" :article="article" class="swiper-slide" /></InlineCarousel></section>
    </AsyncState>
  </div>
</template>
