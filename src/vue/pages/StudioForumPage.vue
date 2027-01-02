<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import DataTable from '../components/dashboard/DataTable.vue';
import StudioShell from '../components/dashboard/StudioShell.vue';
import { ApiError } from '../api';
import { useMeta } from '../composables/useMeta';
import { useToast } from '../composables/useToast';
import { useImgbbUploader } from '../composables/useImgbbUploader';
import { hasStudioSession, studioApi } from '../studio-api';
import type { DataTableColumn } from '../dashboard';
import type {
  StudioForumCategorySummary,
  StudioForumDiscussionStatus,
  StudioForumDiscussionSummary,
  StudioForumPayload,
  StudioForumReplyStatus,
  StudioForumReplySummary,
} from '../types';

useMeta(() => ({ title: 'Forum', path: '/studio/forum', noindex: true }));

type ForumTab = 'discussions' | 'replies' | 'categories';
type EditorKind = 'discussion' | 'reply' | 'category';

const emptyPayload = (): StudioForumPayload => ({
  categories: [], discussions: [], replies: [],
  totals: {
    categories: 0, discussions: 0, publishedDiscussions: 0, pendingDiscussions: 0,
    hiddenDiscussions: 0, replies: 0, visibleReplies: 0, reactions: 0,
  },
});
const data = ref<StudioForumPayload>(emptyPayload());
const loading = ref(true);
const error = ref('');
const authRequired = ref(false);
const busyId = ref('');
let loadSequence = 0;
const { notify } = useToast();

const activeTab = ref<ForumTab>('discussions');
const tabs: { id: ForumTab; label: string; icon: string }[] = [
  { id: 'discussions', label: 'Discussions', icon: 'fa-comments' },
  { id: 'replies', label: 'Replies', icon: 'fa-reply' },
  { id: 'categories', label: 'Categories', icon: 'fa-layer-group' },
];
const discussionQuery = ref('');
const discussionStatus = ref('all');
const discussionCategory = ref('');
const replyQuery = ref('');
const replyStatus = ref('all');
const replyDiscussion = ref('');
const categoryQuery = ref('');
const categoryState = ref('all');

const discussionColumns: DataTableColumn[] = [
  { key: 'cover', label: 'Cover' },
  { key: 'title', label: 'Discussion' },
  { key: 'category', label: 'Category' },
  { key: 'author', label: 'Author' },
  { key: 'status', label: 'Status' },
  { key: 'activity', label: 'Activity' },
  { key: 'actions', label: 'Actions', class: 'text-right' },
];
const replyColumns: DataTableColumn[] = [
  { key: 'discussion', label: 'Discussion' },
  { key: 'reply', label: 'Reply' },
  { key: 'author', label: 'Author' },
  { key: 'status', label: 'Status' },
  { key: 'reactions', label: 'Reactions' },
  { key: 'actions', label: 'Actions', class: 'text-right' },
];
const categoryColumns: DataTableColumn[] = [
  { key: 'title', label: 'Category' },
  { key: 'slug', label: 'Slug' },
  { key: 'description', label: 'Description' },
  { key: 'position', label: 'Position' },
  { key: 'state', label: 'State' },
  { key: 'discussions', label: 'Discussions' },
  { key: 'actions', label: 'Actions', class: 'text-right' },
];

const filteredDiscussions = computed(() => {
  const term = discussionQuery.value.trim().toLocaleLowerCase();
  return data.value.discussions.filter((row) => {
    if (discussionStatus.value !== 'all' && row.status !== discussionStatus.value) return false;
    if (discussionCategory.value && row.categoryId !== discussionCategory.value) return false;
    if (!term) return true;
    return `${row.title} ${row.excerpt} ${row.authorName} ${row.categoryTitle}`.toLocaleLowerCase().includes(term);
  });
});
const filteredReplies = computed(() => {
  const term = replyQuery.value.trim().toLocaleLowerCase();
  return data.value.replies.filter((row) => {
    if (replyStatus.value !== 'all' && row.status !== replyStatus.value) return false;
    if (replyDiscussion.value && row.discussionId !== replyDiscussion.value) return false;
    if (!term) return true;
    return `${row.excerpt} ${row.authorName} ${row.discussionTitle}`.toLocaleLowerCase().includes(term);
  });
});
const filteredCategories = computed(() => {
  const term = categoryQuery.value.trim().toLocaleLowerCase();
  return data.value.categories.filter((row) => {
    if (categoryState.value === 'locked' && !row.locked) return false;
    if (categoryState.value === 'open' && row.locked) return false;
    if (!term) return true;
    return `${row.title} ${row.slug} ${row.description}`.toLocaleLowerCase().includes(term);
  });
});

function messageOf(cause: unknown): string {
  if (cause instanceof ApiError || cause instanceof Error) return cause.message;
  return 'The Forum request could not be completed.';
}
function markAuthFailure(cause: unknown): void {
  if (cause instanceof ApiError && cause.status === 401) authRequired.value = true;
}
async function load(silent = false): Promise<void> {
  const request = ++loadSequence;
  if (!silent) loading.value = true;
  error.value = '';
  authRequired.value = false;
  if (!hasStudioSession()) {
    authRequired.value = true;
    if (!silent) loading.value = false;
    return;
  }
  try {
    const result = await studioApi.forum();
    if (request === loadSequence) data.value = result;
  } catch (cause) {
    if (request !== loadSequence) return;
    data.value = emptyPayload();
    if (cause instanceof ApiError && cause.status === 401) authRequired.value = true;
    else error.value = messageOf(cause);
  } finally {
    if (request === loadSequence && !silent) loading.value = false;
  }
}

async function perform(key: string, action: () => Promise<unknown>, success: string): Promise<void> {
  if (busyId.value) return;
  busyId.value = key;
  error.value = '';
  try {
    await action();
    await load(true);
    notify(success, { tone: 'success' });
  } catch (cause) {
    const message = messageOf(cause);
    error.value = message;
    notify(message, { tone: 'error', duration: 7000 });
    markAuthFailure(cause);
  } finally {
    busyId.value = '';
  }
}

function formatDate(value: string): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}
function statusLabel(status: string): string {
  return ({ Draft: 'Draft', Publish: 'Published', Unpublish: 'Hidden', Removed: 'Removed' } as Record<string, string>)[status] || status;
}
function statusClass(status: string): string {
  if (status === 'Publish') return 'bg-emerald-100 text-emerald-700';
  if (status === 'Draft') return 'bg-amber-100 text-amber-800';
  if (status === 'Removed') return 'bg-slate-200 text-slate-700';
  return 'bg-red-100 text-red-700';
}
function reactionTotal(row: StudioForumReplySummary): number {
  return row.likeCount + row.dislikeCount + row.agreeCount;
}
function categoryName(id: string): string {
  return data.value.categories.find((row) => row.id === id)?.title || 'Unknown category';
}
function discussionTitle(id: string): string {
  return data.value.discussions.find((row) => row.id === id)?.title || 'Unknown discussion';
}
function parentLabel(row: Pick<StudioForumReplySummary, 'parentId'>): string {
  if (!row.parentId) return 'Top-level reply';
  const parent = data.value.replies.find((item) => item.id === row.parentId);
  return parent ? `Reply to ${parent.authorName || 'reader'}` : 'Threaded reply';
}

async function quickDiscussionStatus(row: StudioForumDiscussionSummary): Promise<void> {
  const status: StudioForumDiscussionStatus = row.status === 'Publish' ? 'Unpublish' : 'Publish';
  await perform(`discussion:${row.id}`, () => studioApi.updateForumDiscussion(row.id, { status }),
    status === 'Publish' ? 'Discussion published.' : 'Discussion hidden.');
}
async function quickReplyStatus(row: StudioForumReplySummary): Promise<void> {
  if (row.status === 'Removed' && !window.confirm('Restore this removed reply to the public Forum?')) return;
  const status: StudioForumReplyStatus = row.status === 'Publish' ? 'Unpublish' : 'Publish';
  await perform(`reply:${row.id}`, () => studioApi.updateForumReply(row.id, { status }),
    status === 'Publish' ? 'Reply published.' : 'Reply hidden.');
}
async function removeDiscussion(row: StudioForumDiscussionSummary): Promise<void> {
  if (!window.confirm(`Permanently delete “${row.title}”? Its replies and reactions will also be deleted. This cannot be undone.`)) return;
  await perform(`discussion:${row.id}`, () => studioApi.removeForumDiscussion(row.id), 'Discussion permanently deleted.');
}
async function removeReply(row: StudioForumReplySummary): Promise<void> {
  if (!window.confirm('Permanently delete this reply and all of its reactions? This cannot be undone.')) return;
  await perform(`reply:${row.id}`, () => studioApi.removeForumReply(row.id), 'Reply permanently deleted.');
}
async function removeCategory(row: StudioForumCategorySummary): Promise<void> {
  if (!window.confirm(`Permanently delete “${row.title}”? All ${row.discussionCount} discussion(s) in this category, their replies, and reactions will also be deleted. This cannot be undone.`)) return;
  await perform(`category:${row.id}`, () => studioApi.removeForumCategory(row.id), 'Category permanently deleted.');
}
async function clearReactions(row: StudioForumReplySummary): Promise<void> {
  const count = reactionTotal(row);
  if (!count || !window.confirm(`Permanently remove all ${count} reaction(s) from this reply? Reader accounts and reaction history will not be changed.`)) return;
  await perform(`reactions:${row.id}`, () => studioApi.clearForumReactions(row.id), 'Reply reactions cleared.');
}

const editorOpen = ref(false);
const editorKind = ref<EditorKind>('discussion');
const editingId = ref('');
const editorLoading = ref(false);
const editorSaving = ref(false);
const editorError = ref('');
const discussionForm = reactive({
  categoryId: '', title: '', body: '', authorName: '',
  status: 'Publish' as StudioForumDiscussionStatus, official: false,
  coverImageUrl: '', coverDeleteUrl: '',
});
const replyForm = reactive({
  discussionId: '', parentId: '', body: '', authorName: '',
  status: 'Publish' as StudioForumReplyStatus, official: false,
});
const categoryForm = reactive({ title: '', slug: '', description: '', position: 0, locked: false });
const uploader = useImgbbUploader(studioApi.uploadImage);
const imageUploading = computed(() => uploader.uploading.value);
const coverError = computed(() => uploader.error.value);
const coverNotice = ref('');
const editorTitle = computed(() => {
  if (editorKind.value === 'discussion') return editingId.value ? 'Edit discussion' : 'New discussion';
  if (editorKind.value === 'reply') return editingId.value ? 'Edit reply' : 'New reply';
  return editingId.value ? 'Edit category' : 'New category';
});
const parentOptions = computed(() => data.value.replies.filter((row) =>
  row.discussionId === replyForm.discussionId && !row.parentId && row.id !== editingId.value));

function resetEditorError(): void {
  editorError.value = '';
  coverNotice.value = '';
  uploader.clearError();
}
function closeEditor(): void {
  if (!editorSaving.value && !imageUploading.value) {
    editorOpen.value = false;
    editorLoading.value = false;
    resetEditorError();
  }
}
async function openDiscussion(row?: StudioForumDiscussionSummary): Promise<void> {
  editorKind.value = 'discussion';
  editingId.value = row?.id || '';
  editorOpen.value = true;
  editorLoading.value = Boolean(row);
  resetEditorError();
  Object.assign(discussionForm, {
    categoryId: row?.categoryId || data.value.categories[0]?.id || '',
    title: '', body: '', authorName: '', status: 'Publish' as StudioForumDiscussionStatus,
    official: false, coverImageUrl: '', coverDeleteUrl: '',
  });
  if (!row) return;
  try {
    const detail = await studioApi.getForumDiscussion(row.id);
    if (!editorOpen.value || editorKind.value !== 'discussion' || editingId.value !== row.id) return;
    Object.assign(discussionForm, {
      categoryId: detail.categoryId, title: detail.title, body: detail.body,
      authorName: detail.authorName, status: detail.status, official: detail.official,
      coverImageUrl: detail.coverImageUrl, coverDeleteUrl: detail.coverDeleteUrl,
    });
  } catch (cause) {
    editorError.value = messageOf(cause);
    markAuthFailure(cause);
  } finally {
    if (editingId.value === row.id) editorLoading.value = false;
  }
}
async function openReply(row?: StudioForumReplySummary): Promise<void> {
  editorKind.value = 'reply';
  editingId.value = row?.id || '';
  editorOpen.value = true;
  editorLoading.value = Boolean(row);
  resetEditorError();
  Object.assign(replyForm, {
    discussionId: row?.discussionId || data.value.discussions[0]?.id || '',
    parentId: '', body: '', authorName: '', status: 'Publish' as StudioForumReplyStatus, official: false,
  });
  if (!row) return;
  try {
    const detail = await studioApi.getForumReply(row.id);
    if (!editorOpen.value || editorKind.value !== 'reply' || editingId.value !== row.id) return;
    Object.assign(replyForm, {
      discussionId: detail.discussionId, parentId: detail.parentId, body: detail.body,
      authorName: detail.authorName, status: detail.status, official: detail.official,
    });
  } catch (cause) {
    editorError.value = messageOf(cause);
    markAuthFailure(cause);
  } finally {
    if (editingId.value === row.id) editorLoading.value = false;
  }
}
function openCategory(row?: StudioForumCategorySummary): void {
  editorKind.value = 'category';
  editingId.value = row?.id || '';
  editorOpen.value = true;
  editorLoading.value = false;
  resetEditorError();
  Object.assign(categoryForm, {
    title: row?.title || '', slug: row?.slug || '', description: row?.description || '',
    position: row?.position || 0, locked: row?.locked || false,
  });
}
function forumSlug(value: string): string {
  const clean = value.normalize('NFKC').toLocaleLowerCase()
    .replace(/[’'`]/g, '')
    .replace(/[^\p{Letter}\p{Mark}\p{Number}]+/gu, '-')
    .replace(/^-+|-+$/g, '').replace(/-{2,}/g, '-');
  return Array.from(clean).slice(0, 180).join('').replace(/-+$/g, '');
}
function generateCategorySlug(): void {
  categoryForm.slug = forumSlug(categoryForm.title);
  editorError.value = categoryForm.slug ? '' : 'Enter a title with a letter or number first.';
}
async function coverChanged(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file || imageUploading.value) return;
  coverNotice.value = '';
  uploader.clearError();
  try {
    const result = await uploader.upload(file);
    discussionForm.coverImageUrl = result.url;
    discussionForm.coverDeleteUrl = result.delete_url;
    coverNotice.value = 'Image uploaded. Save the discussion to keep it.';
  } catch (cause) {
    markAuthFailure(cause);
  } finally {
    input.value = '';
  }
}
function coverUrlChanged(): void {
  discussionForm.coverDeleteUrl = '';
  coverNotice.value = '';
  uploader.clearError();
}
function clearCover(): void {
  if (imageUploading.value || editorSaving.value) return;
  discussionForm.coverImageUrl = '';
  discussionForm.coverDeleteUrl = '';
  coverNotice.value = 'Click Save discussion to remove the current cover.';
  uploader.clearError();
}

async function saveDiscussion(): Promise<void> {
  if (editorSaving.value || imageUploading.value) return;
  if (!discussionForm.categoryId) { editorError.value = 'Choose a Forum category.'; return; }
  if (discussionForm.title.trim().length < 4) { editorError.value = 'The discussion title must contain at least 4 characters.'; return; }
  if (!discussionForm.body.trim()) { editorError.value = 'Write the discussion body.'; return; }
  editorSaving.value = true;
  editorError.value = '';
  const editing = Boolean(editingId.value);
  const id = editingId.value;
  try {
    const payload = {
      categoryId: discussionForm.categoryId, title: discussionForm.title.trim(), body: discussionForm.body,
      authorName: discussionForm.authorName.trim(), status: discussionForm.status, official: discussionForm.official,
      coverImageUrl: discussionForm.coverImageUrl.trim(), coverDeleteUrl: discussionForm.coverDeleteUrl,
    };
    if (editing) await studioApi.updateForumDiscussion(id, payload);
    else await studioApi.createForumDiscussion(payload);
    editorOpen.value = false;
    await load(true);
    notify(editing ? 'Discussion updated.' : 'Discussion created.', { tone: 'success' });
  } catch (cause) {
    editorError.value = messageOf(cause);
    markAuthFailure(cause);
  } finally {
    editorSaving.value = false;
  }
}
async function saveReply(): Promise<void> {
  if (editorSaving.value) return;
  if (!replyForm.discussionId) { editorError.value = 'Choose a discussion.'; return; }
  if (!replyForm.body.trim()) { editorError.value = 'Write the reply.'; return; }
  editorSaving.value = true;
  editorError.value = '';
  const editing = Boolean(editingId.value);
  const id = editingId.value;
  try {
    const payload = {
      body: replyForm.body, authorName: replyForm.authorName.trim(),
      status: replyForm.status, official: replyForm.official,
    };
    if (editing) await studioApi.updateForumReply(id, payload);
    else await studioApi.createForumReply({ ...payload, discussionId: replyForm.discussionId, parentId: replyForm.parentId || undefined });
    editorOpen.value = false;
    await load(true);
    notify(editing ? 'Reply updated.' : 'Reply created.', { tone: 'success' });
  } catch (cause) {
    editorError.value = messageOf(cause);
    markAuthFailure(cause);
  } finally {
    editorSaving.value = false;
  }
}
async function saveCategory(): Promise<void> {
  if (editorSaving.value) return;
  if (!categoryForm.title.trim()) { editorError.value = 'Category title is required.'; return; }
  const slug = categoryForm.slug.trim() || forumSlug(categoryForm.title);
  if (!slug) { editorError.value = 'Category slug must contain a letter or number.'; return; }
  editorSaving.value = true;
  editorError.value = '';
  const editing = Boolean(editingId.value);
  const id = editingId.value;
  try {
    const payload = {
      title: categoryForm.title.trim(), slug, description: categoryForm.description,
      position: Number(categoryForm.position) || 0, locked: categoryForm.locked,
    };
    if (editing) await studioApi.updateForumCategory(id, payload);
    else await studioApi.createForumCategory(payload);
    editorOpen.value = false;
    await load(true);
    notify(editing ? 'Category updated.' : 'Category created.', { tone: 'success' });
  } catch (cause) {
    editorError.value = messageOf(cause);
    markAuthFailure(cause);
  } finally {
    editorSaving.value = false;
  }
}

onMounted(() => { void load(); });
</script>

<template>
  <StudioShell active="forum">
    <section aria-labelledby="forum-heading">
      <div class="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <p class="text-xs font-bold uppercase tracking-[0.16em] text-brand">Community moderation</p>
          <h2 id="forum-heading" class="mt-1 text-2xl font-extrabold text-ink sm:text-3xl">Forum management</h2>
          <p class="mt-2 max-w-2xl text-sm text-muted sm:text-base">Manage the categories, discussions, replies, and reactions behind <a href="/forum" target="_blank" rel="noopener" class="font-semibold text-link hover:underline">/forum</a>. Draft and hidden records stay private.</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <button type="button" class="inline-flex min-h-10 items-center gap-2 rounded-xl bg-brand px-4 text-sm font-bold text-accentink transition hover:opacity-90 disabled:opacity-60" :disabled="loading || authRequired || !data.categories.length" title="Create a Forum category first" @click="openDiscussion()"><i class="fa-solid fa-plus" aria-hidden="true"></i> New discussion</button>
          <button type="button" class="inline-flex min-h-10 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-bold text-ink transition hover:border-brand hover:text-brand disabled:opacity-60" :disabled="loading || authRequired || !data.discussions.length" @click="openReply()"><i class="fa-solid fa-reply" aria-hidden="true"></i> New reply</button>
          <button type="button" class="inline-flex min-h-10 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-bold text-ink transition hover:border-brand hover:text-brand disabled:opacity-60" :disabled="loading || authRequired" @click="openCategory()"><i class="fa-solid fa-layer-group" aria-hidden="true"></i> New category</button>
          <a href="/forum" target="_blank" rel="noopener" class="inline-flex min-h-10 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-bold text-ink transition hover:border-brand hover:text-brand"><i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i> View Forum</a>
        </div>
      </div>

      <div class="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <article class="rounded-2xl border border-line bg-surface p-5 shadow-card"><p class="text-xs font-bold uppercase tracking-wider text-muted">Published discussions</p><p class="mt-2 text-3xl font-extrabold text-brand">{{ data.totals.publishedDiscussions }}</p><p class="mt-2 text-xs text-muted">{{ data.totals.discussions }} total · {{ data.totals.hiddenDiscussions }} hidden</p></article>
        <article class="rounded-2xl border border-line bg-surface p-5 shadow-card"><p class="text-xs font-bold uppercase tracking-wider text-muted">Pending review</p><p class="mt-2 text-3xl font-extrabold text-amber-600">{{ data.totals.pendingDiscussions }}</p><p class="mt-2 text-xs text-muted">Reader discussions waiting for approval</p></article>
        <article class="rounded-2xl border border-line bg-surface p-5 shadow-card"><p class="text-xs font-bold uppercase tracking-wider text-muted">Replies</p><p class="mt-2 text-3xl font-extrabold text-brand">{{ data.totals.replies }}</p><p class="mt-2 text-xs text-muted">{{ data.totals.visibleReplies }} currently visible</p></article>
        <article class="rounded-2xl border border-line bg-surface p-5 shadow-card"><p class="text-xs font-bold uppercase tracking-wider text-muted">Categories & reactions</p><p class="mt-2 text-3xl font-extrabold text-brand">{{ data.totals.categories }} <span class="text-lg text-muted">/ {{ data.totals.reactions }}</span></p><p class="mt-2 text-xs text-muted">Categories / total reactions</p></article>
      </div>

      <div v-if="error" class="mt-5 flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 sm:flex-row sm:items-center sm:justify-between" role="alert"><span>{{ error }}</span><button type="button" class="self-start rounded-lg border border-red-200 px-3 py-1.5 text-xs font-bold" @click="load()">Try again</button></div>

      <div v-if="authRequired" class="mt-6 rounded-2xl border border-line bg-surface p-8 text-center shadow-card">
        <span class="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-soft text-2xl text-brand"><i class="fa-solid fa-lock" aria-hidden="true"></i></span>
        <h3 class="mt-4 text-xl font-extrabold text-ink">Editorial sign-in required</h3>
        <p class="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">Your Studio session is missing or has expired. Forum management requires the Forum permission.</p>
        <a href="/dashboard/" class="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-bold text-accentink"><i class="fa-solid fa-right-to-bracket" aria-hidden="true"></i> Open editorial login</a>
      </div>
      <div v-else-if="loading" class="mt-6 grid min-h-64 place-items-center rounded-2xl border border-line bg-surface text-muted shadow-card" role="status"><span><i class="fa-solid fa-spinner fa-spin mr-2 text-brand" aria-hidden="true"></i>Loading Forum…</span></div>

      <template v-else>
        <div class="mt-6 flex gap-2 overflow-x-auto border-b border-line" role="tablist" aria-label="Forum management sections">
          <button v-for="tab in tabs" :key="tab.id" type="button" role="tab" :aria-selected="activeTab === tab.id" :class="['inline-flex min-h-11 shrink-0 items-center gap-2 border-b-2 px-4 text-sm font-bold transition', activeTab === tab.id ? 'border-brand text-brand' : 'border-transparent text-muted hover:text-ink']" @click="activeTab = tab.id"><i :class="['fa-solid', tab.icon]" aria-hidden="true"></i>{{ tab.label }}<span class="rounded-full bg-soft px-2 py-0.5 text-xs">{{ tab.id === 'discussions' ? data.discussions.length : tab.id === 'replies' ? data.replies.length : data.categories.length }}</span></button>
        </div>

        <section v-if="activeTab === 'discussions'" class="mt-5" aria-label="Discussion management">
          <div class="flex flex-col gap-3 lg:flex-row lg:items-center">
            <label class="relative block flex-1"><span class="sr-only">Search discussions</span><i class="fa-solid fa-magnifying-glass pointer-events-none absolute left-3 top-3.5 text-muted" aria-hidden="true"></i><input v-model="discussionQuery" type="search" placeholder="Search discussions, authors, or categories…" class="min-h-11 w-full rounded-xl border border-line bg-surface pl-10 pr-3 text-sm text-ink outline-none focus:border-brand" /></label>
            <select v-model="discussionCategory" aria-label="Filter by category" class="min-h-11 rounded-xl border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-brand"><option value="">All categories</option><option v-for="row in data.categories" :key="row.id" :value="row.id">{{ row.title }}</option></select>
            <select v-model="discussionStatus" aria-label="Filter by discussion status" class="min-h-11 rounded-xl border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-brand"><option value="all">All statuses</option><option value="Draft">Draft</option><option value="Publish">Published</option><option value="Unpublish">Hidden</option></select>
            <button type="button" class="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-bold text-ink hover:border-brand" :disabled="loading" @click="load()"><i :class="['fa-solid', loading ? 'fa-spinner fa-spin' : 'fa-rotate']" aria-hidden="true"></i> Refresh</button>
          </div>
          <p class="mt-4 text-sm font-semibold text-muted">{{ filteredDiscussions.length }} of {{ data.discussions.length }} discussions</p>
          <DataTable v-if="filteredDiscussions.length" class="mt-3" :columns="discussionColumns" :rows="filteredDiscussions" sort-key="createdAt" sort-direction="desc">
            <template #cover="{ row }"><img v-if="row.coverImageUrl" :src="row.coverImageUrl" :alt="`${row.title} cover`" loading="lazy" referrerpolicy="no-referrer" class="h-14 w-14 rounded-xl border border-line bg-soft object-cover" /><span v-else class="grid h-14 w-14 place-items-center rounded-xl bg-soft text-xl text-brand"><i class="fa-regular fa-comments" aria-hidden="true"></i></span></template>
            <template #title="{ row }"><div class="max-w-md"><p class="font-bold text-ink">{{ row.title }}<i v-if="row.official" class="fa-solid fa-circle-check ml-2 text-brand" aria-label="Official"></i></p><p class="mt-1 line-clamp-2 text-xs leading-5 text-muted">{{ row.excerpt }}</p></div></template>
            <template #category="{ row }"><span class="text-sm text-ink2">{{ row.categoryTitle || categoryName(row.categoryId) }}</span></template>
            <template #author="{ row }"><p class="text-sm font-semibold text-ink2">{{ row.authorName || 'Reader' }}</p><p class="mt-1 text-xs text-muted">{{ formatDate(row.createdAt) }}</p></template>
            <template #status="{ row }"><span :class="['inline-flex rounded-full px-2.5 py-1 text-xs font-bold', statusClass(row.status)]">{{ statusLabel(row.status) }}</span></template>
            <template #activity="{ row }"><p class="text-sm text-ink2">{{ row.repliesCount }} replies · {{ row.viewsCount }} views</p><p class="mt-1 text-xs text-muted">{{ formatDate(row.lastReplyAt || row.createdAt) }}</p></template>
            <template #actions="{ row }"><div class="flex min-w-64 flex-wrap justify-end gap-2"><a v-if="row.status === 'Publish'" :href="`/forum/${row.id}`" target="_blank" rel="noopener" class="inline-flex min-h-9 items-center rounded-lg border border-line px-3 text-xs font-bold text-link hover:border-brand">View</a><button type="button" class="inline-flex min-h-9 items-center rounded-lg border border-line px-3 text-xs font-bold text-ink hover:border-brand disabled:opacity-60" :disabled="Boolean(busyId)" @click="openDiscussion(row)"><i class="fa-solid fa-pen mr-1" aria-hidden="true"></i>Edit</button><button type="button" class="inline-flex min-h-9 items-center rounded-lg border border-line px-3 text-xs font-bold text-ink hover:border-brand disabled:opacity-60" :disabled="Boolean(busyId)" @click="quickDiscussionStatus(row)">{{ row.status === 'Publish' ? 'Hide' : 'Publish' }}</button><button type="button" class="inline-flex min-h-9 items-center rounded-lg border border-red-200 px-3 text-xs font-bold text-red-600 hover:bg-red-50 disabled:opacity-60" :disabled="Boolean(busyId)" @click="removeDiscussion(row)">Delete</button></div></template>
          </DataTable>
          <div v-else class="mt-4 rounded-2xl border border-line bg-surface p-8 text-center shadow-card"><i class="fa-regular fa-comments text-3xl text-brand" aria-hidden="true"></i><h3 class="mt-3 text-lg font-bold text-ink">No discussions found</h3><p class="mt-1 text-sm text-muted">Try another filter or create a new discussion.</p></div>
        </section>

        <section v-else-if="activeTab === 'replies'" class="mt-5" aria-label="Reply management">
          <div class="flex flex-col gap-3 lg:flex-row lg:items-center">
            <label class="relative block flex-1"><span class="sr-only">Search replies</span><i class="fa-solid fa-magnifying-glass pointer-events-none absolute left-3 top-3.5 text-muted" aria-hidden="true"></i><input v-model="replyQuery" type="search" placeholder="Search replies, authors, or discussions…" class="min-h-11 w-full rounded-xl border border-line bg-surface pl-10 pr-3 text-sm text-ink outline-none focus:border-brand" /></label>
            <select v-model="replyDiscussion" aria-label="Filter by discussion" class="min-h-11 rounded-xl border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-brand"><option value="">All discussions</option><option v-for="row in data.discussions" :key="row.id" :value="row.id">{{ row.title }}</option></select>
            <select v-model="replyStatus" aria-label="Filter by reply status" class="min-h-11 rounded-xl border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-brand"><option value="all">All statuses</option><option value="Publish">Published</option><option value="Unpublish">Hidden</option><option value="Removed">Removed</option></select>
            <button type="button" class="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-bold text-ink hover:border-brand" :disabled="loading" @click="load()"><i :class="['fa-solid', loading ? 'fa-spinner fa-spin' : 'fa-rotate']" aria-hidden="true"></i> Refresh</button>
          </div>
          <p class="mt-4 text-sm font-semibold text-muted">{{ filteredReplies.length }} of {{ data.replies.length }} replies</p>
          <DataTable v-if="filteredReplies.length" class="mt-3" :columns="replyColumns" :rows="filteredReplies" sort-key="createdAt" sort-direction="desc">
            <template #discussion="{ row }"><p class="max-w-xs text-sm font-bold text-ink">{{ row.discussionTitle || discussionTitle(row.discussionId) }}</p><p class="mt-1 text-xs text-muted">{{ parentLabel(row) }}</p></template>
            <template #reply="{ row }"><p class="line-clamp-2 max-w-md text-sm leading-6 text-ink2">{{ row.excerpt }}</p><p class="mt-1 text-xs text-muted">{{ formatDate(row.createdAt) }}<span v-if="row.editedAt"> · edited</span></p></template>
            <template #author="{ row }"><p class="text-sm font-semibold text-ink2">{{ row.authorName || 'Reader' }}<i v-if="row.official" class="fa-solid fa-circle-check ml-2 text-brand" aria-label="Official"></i></p></template>
            <template #status="{ row }"><span :class="['inline-flex rounded-full px-2.5 py-1 text-xs font-bold', statusClass(row.status)]">{{ statusLabel(row.status) }}</span></template>
            <template #reactions="{ row }"><p class="whitespace-nowrap text-sm text-ink2"><i class="fa-regular fa-thumbs-up mr-1" aria-hidden="true"></i>{{ row.likeCount }} <i class="fa-regular fa-face-smile ml-2 mr-1" aria-hidden="true"></i>{{ row.agreeCount }} <i class="fa-regular fa-thumbs-down ml-2 mr-1" aria-hidden="true"></i>{{ row.dislikeCount }}</p></template>
            <template #actions="{ row }"><div class="flex min-w-72 flex-wrap justify-end gap-2"><button type="button" class="inline-flex min-h-9 items-center rounded-lg border border-line px-3 text-xs font-bold text-ink hover:border-brand disabled:opacity-60" :disabled="Boolean(busyId)" @click="openReply(row)"><i class="fa-solid fa-pen mr-1" aria-hidden="true"></i>Edit</button><button type="button" class="inline-flex min-h-9 items-center rounded-lg border border-line px-3 text-xs font-bold text-ink hover:border-brand disabled:opacity-60" :disabled="Boolean(busyId)" @click="quickReplyStatus(row)">{{ row.status === 'Publish' ? 'Hide' : row.status === 'Removed' ? 'Restore' : 'Publish' }}</button><button v-if="reactionTotal(row)" type="button" class="inline-flex min-h-9 items-center rounded-lg border border-amber-200 px-3 text-xs font-bold text-amber-700 hover:bg-amber-50 disabled:opacity-60" :disabled="Boolean(busyId)" @click="clearReactions(row)">Clear reactions</button><button type="button" class="inline-flex min-h-9 items-center rounded-lg border border-red-200 px-3 text-xs font-bold text-red-600 hover:bg-red-50 disabled:opacity-60" :disabled="Boolean(busyId)" @click="removeReply(row)">Delete</button></div></template>
          </DataTable>
          <div v-else class="mt-4 rounded-2xl border border-line bg-surface p-8 text-center shadow-card"><i class="fa-solid fa-reply text-3xl text-brand" aria-hidden="true"></i><h3 class="mt-3 text-lg font-bold text-ink">No replies found</h3><p class="mt-1 text-sm text-muted">Try another filter or create a new reply.</p></div>
        </section>

        <section v-else class="mt-5" aria-label="Category management">
          <div class="flex flex-col gap-3 sm:flex-row sm:items-center">
            <label class="relative block flex-1"><span class="sr-only">Search categories</span><i class="fa-solid fa-magnifying-glass pointer-events-none absolute left-3 top-3.5 text-muted" aria-hidden="true"></i><input v-model="categoryQuery" type="search" placeholder="Search Forum categories…" class="min-h-11 w-full rounded-xl border border-line bg-surface pl-10 pr-3 text-sm text-ink outline-none focus:border-brand" /></label>
            <select v-model="categoryState" aria-label="Filter by category state" class="min-h-11 rounded-xl border border-line bg-surface px-3 text-sm text-ink outline-none focus:border-brand"><option value="all">Open and locked</option><option value="open">Open only</option><option value="locked">Locked only</option></select>
            <button type="button" class="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-bold text-ink hover:border-brand" :disabled="loading" @click="load()"><i :class="['fa-solid', loading ? 'fa-spinner fa-spin' : 'fa-rotate']" aria-hidden="true"></i> Refresh</button>
          </div>
          <p class="mt-4 text-sm font-semibold text-muted">{{ filteredCategories.length }} of {{ data.categories.length }} categories</p>
          <DataTable v-if="filteredCategories.length" class="mt-3" :columns="categoryColumns" :rows="filteredCategories" sort-key="position" sort-direction="asc">
            <template #title="{ row }"><p class="font-bold text-ink">{{ row.title }}</p><p class="mt-1 text-xs text-muted">{{ formatDate(row.createdAt) }}</p></template>
            <template #slug="{ row }"><code class="rounded-lg bg-soft px-2 py-1 text-xs text-ink2">{{ row.slug }}</code></template>
            <template #description="{ row }"><p class="line-clamp-2 max-w-sm text-sm text-muted">{{ row.description || '—' }}</p></template>
            <template #position="{ row }"><span class="text-sm font-semibold text-ink2">{{ row.position }}</span></template>
            <template #state="{ row }"><span :class="['inline-flex rounded-full px-2.5 py-1 text-xs font-bold', row.locked ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700']">{{ row.locked ? 'Locked' : 'Open' }}</span></template>
            <template #discussions="{ row }"><span class="text-sm font-semibold text-ink2">{{ row.discussionCount }}</span></template>
            <template #actions="{ row }"><div class="flex min-w-40 justify-end gap-2"><button type="button" class="inline-flex min-h-9 items-center rounded-lg border border-line px-3 text-xs font-bold text-ink hover:border-brand disabled:opacity-60" :disabled="Boolean(busyId)" @click="openCategory(row)"><i class="fa-solid fa-pen mr-1" aria-hidden="true"></i>Edit</button><button type="button" class="inline-flex min-h-9 items-center rounded-lg border border-red-200 px-3 text-xs font-bold text-red-600 hover:bg-red-50 disabled:opacity-60" :disabled="Boolean(busyId)" @click="removeCategory(row)">Delete</button></div></template>
          </DataTable>
          <div v-else class="mt-4 rounded-2xl border border-line bg-surface p-8 text-center shadow-card"><i class="fa-solid fa-layer-group text-3xl text-brand" aria-hidden="true"></i><h3 class="mt-3 text-lg font-bold text-ink">No categories found</h3><p class="mt-1 text-sm text-muted">Try another filter or create a new category.</p></div>
        </section>
      </template>
    </section>

    <div v-if="editorOpen" class="fixed inset-0 z-[100] grid place-items-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-sm sm:p-6" role="presentation" @click.self="closeEditor">
      <section :key="`${editorKind}:${editingId}`" role="dialog" aria-modal="true" :aria-labelledby="`forum-editor-${editorKind}`" class="max-h-[calc(100vh-2rem)] w-full max-w-3xl overflow-y-auto rounded-2xl border border-line bg-surface p-5 shadow-2xl sm:p-8">
        <div class="flex items-start justify-between gap-4"><div><p class="text-xs font-bold uppercase tracking-[0.16em] text-brand">Forum management</p><h3 :id="`forum-editor-${editorKind}`" class="mt-1 text-xl font-extrabold text-ink sm:text-2xl">{{ editorTitle }}</h3></div><button type="button" class="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-muted hover:bg-soft hover:text-brand" aria-label="Close Forum editor" :disabled="editorSaving || imageUploading" @click="closeEditor"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button></div>

        <div v-if="editorLoading" class="mt-8 grid min-h-48 place-items-center text-muted" role="status"><span><i class="fa-solid fa-spinner fa-spin mr-2 text-brand" aria-hidden="true"></i>Loading Forum details…</span></div>

        <form v-else-if="editorKind === 'discussion'" class="mt-6 grid gap-5" @submit.prevent="saveDiscussion">
          <div class="grid gap-4 md:grid-cols-2">
            <label for="forum-discussion-category" class="grid gap-2 text-sm font-bold text-ink">Category<select id="forum-discussion-category" v-model="discussionForm.categoryId" required class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand"><option value="" disabled>Choose a category</option><option v-for="row in data.categories" :key="row.id" :value="row.id">{{ row.title }}{{ row.locked ? ' (locked)' : '' }}</option></select></label>
            <label for="forum-discussion-author" class="grid gap-2 text-sm font-bold text-ink">Author name<input id="forum-discussion-author" v-model="discussionForm.authorName" maxlength="160" placeholder="Defaults to your Studio name" class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand" /></label>
          </div>
          <label for="forum-discussion-title" class="grid gap-2 text-sm font-bold text-ink">Title<input id="forum-discussion-title" v-model="discussionForm.title" required minlength="4" maxlength="160" class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand" /></label>
          <label for="forum-discussion-body" class="grid gap-2 text-sm font-bold text-ink">Body<textarea id="forum-discussion-body" v-model="discussionForm.body" required rows="8" maxlength="20000" class="rounded-xl border border-line bg-background p-3 font-normal leading-6 text-ink outline-none focus:border-brand"></textarea><span class="text-xs font-normal text-muted">HTML is sanitized by the public Forum. The visible body is limited to 8,000 characters.</span></label>
          <div class="grid gap-4 sm:grid-cols-2">
            <label for="forum-discussion-status" class="grid gap-2 text-sm font-bold text-ink">Status<select id="forum-discussion-status" v-model="discussionForm.status" class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand"><option value="Draft">Draft</option><option value="Publish">Published</option><option value="Unpublish">Hidden</option></select></label>
            <label class="flex min-h-11 items-center gap-3 rounded-xl border border-line bg-background px-3 text-sm font-semibold text-ink2"><input v-model="discussionForm.official" type="checkbox" class="h-4 w-4 accent-[var(--brand)]" /> Official discussion <i class="fa-solid fa-circle-check text-brand" aria-hidden="true"></i></label>
          </div>

          <div class="grid gap-3">
            <span class="text-sm font-bold text-ink">Cover image</span>
            <div class="grid gap-4 sm:grid-cols-[160px_minmax(0,1fr)] sm:items-start">
              <div class="grid h-40 w-40 place-items-center overflow-hidden rounded-xl border border-line bg-soft text-muted"><img v-if="discussionForm.coverImageUrl" :src="discussionForm.coverImageUrl" alt="Discussion cover preview" referrerpolicy="no-referrer" class="h-full w-full object-cover" /><i v-else class="fa-regular fa-image text-4xl" aria-hidden="true"></i></div>
              <div class="grid gap-3">
                <label for="forum-discussion-cover-url" class="grid gap-2 text-sm font-semibold text-ink2">Image URL<input id="forum-discussion-cover-url" v-model="discussionForm.coverImageUrl" type="url" maxlength="2048" placeholder="https://…" class="min-h-11 w-full rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand" :disabled="imageUploading || editorSaving" @input="coverUrlChanged" /></label>
                <label for="forum-discussion-cover-file" class="grid gap-2 text-sm font-semibold text-ink2">Upload with ImgBB<input id="forum-discussion-cover-file" type="file" accept="image/jpeg,image/png,image/webp" class="w-full rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink file:mr-3 file:rounded-lg file:border-0 file:bg-soft file:px-3 file:py-2 file:font-bold file:text-ink2" :disabled="imageUploading || editorSaving" @change="coverChanged" /></label>
                <p class="text-xs font-normal text-muted">JPG, PNG, or WebP. The image is uploaded before the discussion is saved.</p>
                <p v-if="imageUploading" class="text-xs font-normal text-brand" role="status"><i class="fa-solid fa-spinner fa-spin mr-1" aria-hidden="true"></i>Uploading cover…</p>
                <div><button v-if="discussionForm.coverImageUrl" type="button" class="min-h-9 rounded-lg border border-red-200 px-3 text-xs font-bold text-red-600 hover:bg-red-50 disabled:opacity-60" :disabled="imageUploading || editorSaving" @click="clearCover">Clear image</button></div>
                <p v-if="coverNotice" class="text-xs font-normal text-emerald-700" role="status">{{ coverNotice }}</p><p v-if="coverError" class="text-xs font-normal text-red-600" role="alert">{{ coverError }}</p>
              </div>
            </div>
          </div>

          <p v-if="editorError" class="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700" role="alert">{{ editorError }}</p>
          <div class="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" class="min-h-11 rounded-xl border border-line px-4 text-sm font-bold text-ink hover:bg-soft disabled:opacity-60" :disabled="editorSaving || imageUploading" @click="closeEditor">Cancel</button><button type="submit" class="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand px-5 text-sm font-bold text-accentink disabled:opacity-60" :disabled="editorSaving || imageUploading"><i :class="['fa-solid', editorSaving ? 'fa-spinner fa-spin' : 'fa-floppy-disk']" aria-hidden="true"></i>{{ editorSaving ? 'Saving…' : 'Save discussion' }}</button></div>
        </form>

        <form v-else-if="editorKind === 'reply'" class="mt-6 grid gap-5" @submit.prevent="saveReply">
          <div v-if="editingId" class="grid gap-4 rounded-xl bg-soft p-4 text-sm sm:grid-cols-2"><div><p class="font-bold text-muted">Discussion</p><p class="mt-1 font-semibold text-ink">{{ discussionTitle(replyForm.discussionId) }}</p></div><div><p class="font-bold text-muted">Thread position</p><p class="mt-1 font-semibold text-ink">{{ parentLabel(replyForm) }}</p></div></div>
          <div v-else class="grid gap-4 md:grid-cols-2">
            <label for="forum-reply-discussion" class="grid gap-2 text-sm font-bold text-ink">Discussion<select id="forum-reply-discussion" v-model="replyForm.discussionId" required class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand" @change="replyForm.parentId = ''"><option value="" disabled>Choose a discussion</option><option v-for="row in data.discussions" :key="row.id" :value="row.id">{{ row.title }} ({{ statusLabel(row.status) }})</option></select></label>
            <label for="forum-reply-parent" class="grid gap-2 text-sm font-bold text-ink">Parent reply<select id="forum-reply-parent" v-model="replyForm.parentId" class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand"><option value="">Top-level reply</option><option v-for="row in parentOptions" :key="row.id" :value="row.id">{{ row.authorName || 'Reader' }}: {{ row.excerpt }}</option></select><span class="text-xs font-normal text-muted">Choose a top-level reply to keep one-level indentation.</span></label>
          </div>
          <label for="forum-reply-author" class="grid gap-2 text-sm font-bold text-ink">Author name<input id="forum-reply-author" v-model="replyForm.authorName" maxlength="160" placeholder="Defaults to your Studio name" class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand" /></label>
          <label for="forum-reply-body" class="grid gap-2 text-sm font-bold text-ink">Reply<textarea id="forum-reply-body" v-model="replyForm.body" required rows="7" maxlength="10000" class="rounded-xl border border-line bg-background p-3 font-normal leading-6 text-ink outline-none focus:border-brand"></textarea><span class="text-xs font-normal text-muted">The visible reply is limited to 4,000 characters.</span></label>
          <div class="grid gap-4 sm:grid-cols-2">
            <label for="forum-reply-status" class="grid gap-2 text-sm font-bold text-ink">Status<select id="forum-reply-status" v-model="replyForm.status" class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand"><option value="Publish">Published</option><option value="Unpublish">Hidden</option><option v-if="editingId" value="Removed">Removed</option></select></label>
            <label class="flex min-h-11 items-center gap-3 rounded-xl border border-line bg-background px-3 text-sm font-semibold text-ink2"><input v-model="replyForm.official" type="checkbox" class="h-4 w-4 accent-[var(--brand)]" /> Official reply <i class="fa-solid fa-circle-check text-brand" aria-hidden="true"></i></label>
          </div>
          <p v-if="editorError" class="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700" role="alert">{{ editorError }}</p>
          <div class="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" class="min-h-11 rounded-xl border border-line px-4 text-sm font-bold text-ink hover:bg-soft disabled:opacity-60" :disabled="editorSaving" @click="closeEditor">Cancel</button><button type="submit" class="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand px-5 text-sm font-bold text-accentink disabled:opacity-60" :disabled="editorSaving"><i :class="['fa-solid', editorSaving ? 'fa-spinner fa-spin' : 'fa-floppy-disk']" aria-hidden="true"></i>{{ editorSaving ? 'Saving…' : 'Save reply' }}</button></div>
        </form>

        <form v-else class="mt-6 grid gap-5" @submit.prevent="saveCategory">
          <div class="grid gap-4 md:grid-cols-2">
            <label for="forum-category-title" class="grid gap-2 text-sm font-bold text-ink">Title<input id="forum-category-title" v-model="categoryForm.title" required maxlength="120" class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand" /></label>
            <label for="forum-category-position" class="grid gap-2 text-sm font-bold text-ink">Position<input id="forum-category-position" v-model.number="categoryForm.position" type="number" min="0" max="1000000" step="1" class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand" /></label>
          </div>
          <label for="forum-category-slug" class="grid gap-2 text-sm font-bold text-ink">Slug<div class="flex gap-2"><input id="forum-category-slug" v-model="categoryForm.slug" maxlength="180" placeholder="Generated from title" class="min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand" /><button type="button" class="min-h-11 rounded-xl border border-line px-3 text-xs font-bold text-brand hover:bg-soft" @click="generateCategorySlug">Generate</button></div></label>
          <label for="forum-category-description" class="grid gap-2 text-sm font-bold text-ink">Description<textarea id="forum-category-description" v-model="categoryForm.description" rows="4" maxlength="1000" class="rounded-xl border border-line bg-background p-3 font-normal text-ink outline-none focus:border-brand"></textarea></label>
          <label class="flex min-h-11 items-center gap-3 rounded-xl border border-line bg-background px-3 text-sm font-semibold text-ink2"><input v-model="categoryForm.locked" type="checkbox" class="h-4 w-4 accent-[var(--brand)]" /> Lock new reader discussions in this category</label>
          <p class="rounded-xl bg-soft px-4 py-3 text-xs leading-5 text-muted">Deleting a category also deletes its discussions, replies, and reactions. Existing discussions can be moved by editing their category instead.</p>
          <p v-if="editorError" class="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700" role="alert">{{ editorError }}</p>
          <div class="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" class="min-h-11 rounded-xl border border-line px-4 text-sm font-bold text-ink hover:bg-soft disabled:opacity-60" :disabled="editorSaving" @click="closeEditor">Cancel</button><button type="submit" class="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand px-5 text-sm font-bold text-accentink disabled:opacity-60" :disabled="editorSaving"><i :class="['fa-solid', editorSaving ? 'fa-spinner fa-spin' : 'fa-floppy-disk']" aria-hidden="true"></i>{{ editorSaving ? 'Saving…' : 'Save category' }}</button></div>
        </form>
      </section>
    </div>
  </StudioShell>
</template>
