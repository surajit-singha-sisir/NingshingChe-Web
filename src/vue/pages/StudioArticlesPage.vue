<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import DataTable from '../components/dashboard/DataTable.vue';
import TableActions from '../components/dashboard/TableActions.vue';
import StudioShell from '../components/dashboard/StudioShell.vue';
import type { DataTableColumn } from '../dashboard';
import { useMeta } from '../composables/useMeta';
import { hasStudioSession, studioApi } from '../studio-api';
import { ApiError } from '../api';
import { absoluteUrl } from '../../meta';
import type { StudioArticle } from '../types';

const route = useRoute();
const router = useRouter();
const articles = ref<StudioArticle[]>([]);
const showingUserArticles = ref(route.query.view === 'user');
const loading = ref(true);
const error = ref('');
const authRequired = ref(false);
const notice = ref('');
const sortKey = ref('publishedDate');
const sortDirection = ref<'asc' | 'desc'>('desc');
const deleteTarget = ref<StudioArticle | null>(null);
const deleteKind = ref<'article' | 'user'>('article');
const deleting = ref(false);
const deleteError = ref('');
let loadSequence = 0;

useMeta(() => ({
  title: showingUserArticles.value ? 'User Articles' : 'Articles',
  path: showingUserArticles.value ? '/studio/articles?view=user' : '/studio/articles',
  noindex: true,
}));

const columns = computed<DataTableColumn[]>(() => [
  { key: 'thumbnail', label: 'Thumbnail' },
  { key: 'title', label: 'Title', sortable: true },
  { key: 'author', label: showingUserArticles.value ? 'Writer' : 'Author', sortable: true },
  { key: 'publishedDate', label: showingUserArticles.value ? 'Submitted' : 'Published date', sortable: true },
  { key: 'actions', label: 'Action', class: 'text-right' },
]);

const sortedArticles = computed(() => {
  const direction = sortDirection.value === 'asc' ? 1 : -1;
  return [...articles.value].sort((a, b) => {
    const left = sortKey.value === 'publishedDate'
      ? (showingUserArticles.value ? a.createdAt : a.publishedDate || a.createdAt.slice(0, 10))
      : String(a[sortKey.value as keyof StudioArticle] ?? '');
    const right = sortKey.value === 'publishedDate'
      ? (showingUserArticles.value ? b.createdAt : b.publishedDate || b.createdAt.slice(0, 10))
      : String(b[sortKey.value as keyof StudioArticle] ?? '');
    return String(left).localeCompare(String(right), undefined, { numeric: true, sensitivity: 'base' }) * direction;
  });
});

function sortBy(key: string): void {
  if (!['title', 'author', 'publishedDate'].includes(key)) return;
  if (sortKey.value === key) sortDirection.value = sortDirection.value === 'asc' ? 'desc' : 'asc';
  else {
    sortKey.value = key;
    sortDirection.value = key === 'publishedDate' ? 'desc' : 'asc';
  }
}

function messageOf(cause: unknown): string {
  if (cause instanceof ApiError) return cause.message;
  if (cause instanceof Error) return cause.message;
  return 'The article request could not be completed.';
}

async function load(): Promise<void> {
  const request = ++loadSequence;
  const userMode = showingUserArticles.value;
  loading.value = true;
  error.value = '';
  authRequired.value = false;
  if (!hasStudioSession()) {
    authRequired.value = true;
    loading.value = false;
    return;
  }
  // Never leave rows from the other dataset visible if a request fails.
  articles.value = [];
  try {
    const result = userMode ? await studioApi.userArticles() : await studioApi.list();
    if (request !== loadSequence) return;
    articles.value = result.items;
  } catch (cause) {
    if (request !== loadSequence) return;
    if (cause instanceof ApiError && cause.status === 401) authRequired.value = true;
    else error.value = messageOf(cause);
  } finally {
    if (request === loadSequence) loading.value = false;
  }
}

async function setView(userMode: boolean): Promise<void> {
  showingUserArticles.value = userMode;
  notice.value = '';
  deleteTarget.value = null;
  deleteError.value = '';
  sortKey.value = 'publishedDate';
  sortDirection.value = 'desc';
  await router.replace({ query: userMode ? { view: 'user' } : {} }).catch(() => undefined);
  await load();
}

function showUserArticles(): void { void setView(true); }
function showLibrary(): void { void setView(false); }

function publicUrl(article: StudioArticle): string {
  // Reader submissions do not have a blogs URL. The reader API also exposes
  // only status=Publish, so other editorial states stay unlinked.
  if (showingUserArticles.value || !article.path || article.status.trim().toLowerCase() !== 'publish') return '';
  return absoluteUrl(article.path);
}

function formatDate(article: StudioArticle): string {
  const value = showingUserArticles.value
    ? article.createdAt
    : article.publishedDate || (article.status.trim().toLowerCase() === 'publish' ? article.createdAt.slice(0, 10) : '');
  if (!value) return showingUserArticles.value ? 'Not submitted' : 'Not published';
  const date = new Date(value.length === 10 ? `${value}T00:00:00Z` : value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' }).format(date);
}

function statusClass(status: string): string {
  const value = status.trim().toLowerCase();
  if (['publish', 'published', 'approved'].includes(value)) return 'bg-emerald-100 text-emerald-700';
  if (value === 'rejected') return 'bg-red-100 text-red-700';
  return 'bg-amber-100 text-amber-800';
}

function requestDelete(article: StudioArticle): void {
  deleteError.value = '';
  deleteKind.value = showingUserArticles.value ? 'user' : 'article';
  deleteTarget.value = article;
}

async function confirmDelete(): Promise<void> {
  const target = deleteTarget.value;
  if (!target || deleting.value) return;
  const kind = deleteKind.value;
  deleting.value = true;
  deleteError.value = '';
  try {
    if (kind === 'user') await studioApi.removeUserArticle(target.id);
    else await studioApi.remove(target.id);
    articles.value = articles.value.filter((article) => article.id !== target.id);
    deleteTarget.value = null;
    notice.value = kind === 'user'
      ? `“${target.title}” was deleted from User Articles.`
      : `“${target.title}” was deleted.`;
  } catch (cause) {
    if (cause instanceof ApiError && cause.status === 401) {
      authRequired.value = true;
      deleteTarget.value = null;
    } else deleteError.value = messageOf(cause);
  } finally {
    deleting.value = false;
  }
}

onMounted(load);
</script>

<template>
  <StudioShell active="articles">
    <section aria-labelledby="articles-heading">
      <div class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p class="text-xs font-bold uppercase tracking-[0.16em] text-brand">{{ showingUserArticles ? 'Reader contributions' : 'Content library' }}</p>
          <h2 id="articles-heading" class="mt-1 text-2xl font-extrabold text-ink sm:text-3xl">{{ showingUserArticles ? 'User Articles' : 'Articles' }}</h2>
          <p class="mt-2 max-w-2xl text-sm text-muted sm:text-base">{{ showingUserArticles ? 'Review every article submitted by readers, with the same editorial actions.' : 'Manage every published article and draft from one place.' }}</p>
        </div>
        <div class="flex flex-wrap gap-2 self-start sm:self-auto">
          <button v-if="showingUserArticles" type="button" class="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-bold text-ink transition hover:border-brand hover:text-brand" :disabled="loading" @click="showLibrary"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> All Articles</button>
          <button type="button" class="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border px-4 text-sm font-bold transition" :class="showingUserArticles ? 'border-brand bg-brand text-accentink' : 'border-line bg-surface text-ink hover:border-brand hover:text-brand'" :aria-pressed="showingUserArticles" :disabled="loading" @click="showUserArticles"><i class="fa-solid fa-users" aria-hidden="true"></i> User Articles</button>
          <router-link to="/studio/articles/new" class="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-bold text-accentink transition hover:opacity-90"><i class="fa-solid fa-plus" aria-hidden="true"></i> New article</router-link>
          <button type="button" class="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-bold text-ink transition hover:border-brand hover:text-brand" :disabled="loading" @click="load">
            <i :class="['fa-solid', loading ? 'fa-spinner fa-spin' : 'fa-rotate']" aria-hidden="true"></i> Refresh
          </button>
        </div>
      </div>

      <div v-if="notice" class="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800" role="status">{{ notice }}</div>
      <div v-if="error" class="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700" role="alert">{{ error }}</div>

      <div v-if="authRequired" class="mt-6 rounded-2xl border border-line bg-surface p-8 text-center shadow-card">
        <span class="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-soft text-2xl text-brand"><i class="fa-solid fa-lock" aria-hidden="true"></i></span>
        <h3 class="mt-4 text-xl font-extrabold text-ink">Editorial sign-in required</h3>
        <p class="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">Your Studio session is missing or has expired. Use the standalone editorial login to continue.</p>
        <a href="/dashboard/" class="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-bold text-accentink transition hover:opacity-90"><i class="fa-solid fa-right-to-bracket" aria-hidden="true"></i> Open editorial login</a>
      </div>

      <div v-else-if="loading" class="mt-6 grid min-h-64 place-items-center rounded-2xl border border-line bg-surface text-muted shadow-card" role="status"><span><i class="fa-solid fa-spinner fa-spin mr-2 text-brand" aria-hidden="true"></i>{{ showingUserArticles ? 'Loading all user articles…' : 'Loading all articles…' }}</span></div>

      <template v-else>
        <div class="mt-6 flex flex-wrap items-center justify-between gap-3">
          <p class="text-sm font-semibold text-muted"><span class="font-extrabold text-ink">{{ articles.length }}</span> {{ showingUserArticles ? 'user article' : 'article' }}{{ articles.length === 1 ? '' : 's' }} {{ showingUserArticles ? 'submitted by readers' : 'in the library' }}</p>
          <p class="text-xs text-muted">Select a column heading to sort. {{ showingUserArticles ? 'Submissions include every moderation status.' : 'Drafts are not publicly linked.' }}</p>
        </div>
        <div v-if="sortedArticles.length" class="mt-3">
          <DataTable :columns="columns" :rows="sortedArticles" :sort-key="sortKey" :sort-direction="sortDirection" @sort="sortBy">
            <template #thumbnail="{ row }">
              <img v-if="row.image" :src="row.image" alt="" loading="lazy" referrerpolicy="no-referrer" class="h-14 w-20 rounded-lg border border-line object-cover" />
              <span v-else class="grid h-14 w-20 place-items-center rounded-lg bg-soft text-muted" aria-label="No thumbnail"><i class="fa-regular fa-image" aria-hidden="true"></i></span>
            </template>
            <template #title="{ row }">
              <div class="max-w-md">
                <a v-if="publicUrl(row)" :href="publicUrl(row)" target="_blank" rel="noopener noreferrer" class="font-bold text-ink transition hover:text-brand hover:underline">{{ row.title }}<i class="fa-solid fa-arrow-up-right-from-square ml-2 text-xs text-brand" aria-hidden="true"></i><span class="sr-only">(opens in a new tab)</span></a>
                <span v-else class="font-bold text-ink">{{ row.title }}</span>
                <div class="mt-1.5 flex flex-wrap items-center gap-2">
                  <span class="rounded-full px-2.5 py-0.5 text-[0.65rem] font-bold uppercase tracking-wide" :class="statusClass(row.status)">{{ row.status }}</span>
                  <span v-if="!publicUrl(row)" class="text-xs text-muted">{{ showingUserArticles ? 'Reader submission' : 'No public link' }}</span>
                </div>
              </div>
            </template>
            <template #author="{ row }"><span class="text-sm font-semibold text-ink2">{{ row.author || 'Unassigned' }}</span></template>
            <template #publishedDate="{ row }"><span class="whitespace-nowrap text-sm text-muted">{{ formatDate(row) }}</span></template>
            <template #actions="{ row }">
              <TableActions
                :edit-label="`Edit ${row.title}`"
                :delete-label="`Delete ${row.title}`"
                :edit-to="showingUserArticles ? `/studio/user-articles/${encodeURIComponent(row.id)}/edit` : `/studio/articles/${encodeURIComponent(row.id)}/edit`"
                @delete="requestDelete(row)"
              />
            </template>
          </DataTable>
        </div>
        <div v-else class="mt-3 grid min-h-56 place-items-center rounded-2xl border border-dashed border-line bg-surface p-8 text-center"><div><i class="fa-regular fa-newspaper text-3xl text-brand" aria-hidden="true"></i><h3 class="mt-3 text-lg font-bold text-ink">{{ showingUserArticles ? 'No user articles found' : 'No articles found' }}</h3><p class="mt-1 text-sm text-muted">{{ showingUserArticles ? 'Reader submissions will appear here.' : 'The article library is empty.' }}</p></div></div>
      </template>
    </section>

    <div v-if="deleteTarget" class="fixed inset-0 z-[100] grid place-items-center bg-slate-950/60 p-4 backdrop-blur-sm" role="presentation" @click.self="!deleting && (deleteTarget = null)">
      <section role="alertdialog" aria-modal="true" aria-labelledby="delete-title" aria-describedby="delete-description" class="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-2xl">
        <span class="grid h-12 w-12 place-items-center rounded-xl bg-red-100 text-xl text-red-600"><i class="fa-regular fa-trash-can" aria-hidden="true"></i></span>
        <h2 id="delete-title" class="mt-4 text-xl font-extrabold text-ink">Delete this {{ deleteKind === 'user' ? 'user article' : 'article' }}?</h2>
        <p id="delete-description" class="mt-2 text-sm leading-6 text-muted"><strong class="text-ink">Warning:</strong> “{{ deleteTarget.title }}” will be permanently deleted. This action cannot be undone.</p>
        <p v-if="deleteError" class="mt-4 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700" role="alert">{{ deleteError }}</p>
        <div class="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" class="min-h-11 rounded-xl border border-line px-4 text-sm font-bold text-ink transition hover:bg-soft" :disabled="deleting" @click="deleteTarget = null">Cancel</button>
          <button type="button" class="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 text-sm font-bold text-white transition hover:bg-red-700 disabled:opacity-60" :disabled="deleting" @click="confirmDelete"><i :class="['fa-regular', deleting ? 'fa-spinner fa-spin' : 'fa-trash-can']" aria-hidden="true"></i>{{ deleting ? 'Deleting…' : deleteKind === 'user' ? 'Yes, delete user article' : 'Yes, delete article' }}</button>
        </div>
      </section>
    </div>
  </StudioShell>
</template>
