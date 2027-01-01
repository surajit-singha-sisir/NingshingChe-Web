<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import DataTable from '../components/dashboard/DataTable.vue';
import StudioShell from '../components/dashboard/StudioShell.vue';
import { ApiError } from '../api';
import { useMeta } from '../composables/useMeta';
import { useToast } from '../composables/useToast';
import { useImgbbUploader } from '../composables/useImgbbUploader';
import { hasStudioSession, studioApi } from '../studio-api';
import {
  discardStudioPdf,
  pdfFileError,
  uploadStudioPdf,
  type StudioPdfUploadResult,
} from '../studio-pdf';
import type { DataTableColumn } from '../dashboard';
import type { StudioBook, StudioBookInput, StudioImageMeta } from '../types';

useMeta(() => ({ title: 'Books', path: '/studio/books', noindex: true }));

interface BookFormState {
  title: string;
  image: string;
  publishedDate: string;
  link: string;
  fileStoragePath: string;
  authorOrEditor: string;
  edition: string;
  category: string;
  pageCount: number;
  fileSizeMb: number;
  description: string;
}

const books = ref<StudioBook[]>([]);
const loading = ref(true);
const error = ref('');
const authRequired = ref(false);
const query = ref('');
const sortKey = ref('title');
const sortDirection = ref<'asc' | 'desc'>('asc');
const { notify } = useToast();

const columns: DataTableColumn[] = [
  { key: 'image', label: 'Cover' },
  { key: 'title', label: 'Book', sortable: true },
  { key: 'edition', label: 'Edition' },
  { key: 'category', label: 'Category' },
  { key: 'fileProvider', label: 'File' },
  { key: 'pageCount', label: 'Pages', sortable: true },
  { key: 'publishedDate', label: 'Published', sortable: true },
  { key: 'actions', label: 'Action', class: 'text-right' },
];

const filteredBooks = computed(() => {
  const term = query.value.trim().toLocaleLowerCase();
  const direction = sortDirection.value === 'asc' ? 1 : -1;
  return books.value
    .filter((book) => {
      if (!term) return true;
      return [book.title, book.authorOrEditor, book.edition, book.category, book.description]
        .some((value) => value.toLocaleLowerCase().includes(term));
    })
    .sort((left, right) => {
      const a = left[sortKey.value as keyof StudioBook] ?? '';
      const b = right[sortKey.value as keyof StudioBook] ?? '';
      if (typeof a === 'number' && typeof b === 'number') return (a - b) * direction;
      return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' }) * direction;
    });
});

function sortBy(key: string): void {
  if (!['title', 'pageCount', 'publishedDate'].includes(key)) return;
  if (sortKey.value === key) sortDirection.value = sortDirection.value === 'asc' ? 'desc' : 'asc';
  else {
    sortKey.value = key;
    sortDirection.value = 'asc';
  }
}

function messageOf(cause: unknown): string {
  if (cause instanceof ApiError || cause instanceof Error) return cause.message;
  return 'The book request could not be completed.';
}

function formatDate(value: string): string {
  if (!value) return 'Not dated';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(`${value}T00:00:00Z`);
    if (!Number.isNaN(date.getTime())) return new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' }).format(date);
  }
  return value;
}

async function load(): Promise<void> {
  loading.value = true;
  error.value = '';
  authRequired.value = false;
  if (!hasStudioSession()) {
    authRequired.value = true;
    loading.value = false;
    return;
  }
  try {
    const result = await studioApi.books();
    books.value = result.items;
  } catch (cause) {
    if (cause instanceof ApiError && cause.status === 401) authRequired.value = true;
    else error.value = messageOf(cause);
  } finally {
    loading.value = false;
  }
}

const editorOpen = ref(false);
const editingBookId = ref('');
const currentBook = ref<StudioBook | null>(null);
const keepingStoredPdf = computed(() => currentBook.value?.fileProvider === 'supabase-storage' && Boolean(currentBook.value.fileStoragePath));
const saving = ref(false);
const editorError = ref('');
const form = reactive<BookFormState>({
  title: '', image: '', publishedDate: '', link: '', fileStoragePath: '',
  authorOrEditor: '', edition: '', category: '', pageCount: 0, fileSizeMb: 0, description: '',
});
const sourceTab = ref<'upload' | 'url'>('upload');
const sourceTabs = [
  { id: 'upload' as const, label: 'Upload PDF' },
  { id: 'url' as const, label: 'External URL' },
];
const pendingPdf = ref<File | null>(null);
const pdfNotice = ref('');
const pdfError = ref('');
const coverDeleteUrl = ref('');
const coverMeta = ref<StudioImageMeta>({});
const coverTouched = ref(false);
const uploader = useImgbbUploader(studioApi.uploadImage);
const imageUploading = computed(() => uploader.uploading.value);
const imageError = computed(() => uploader.error.value);

function selectSource(id: 'upload' | 'url'): void {
  sourceTab.value = id;
  pdfError.value = '';
  editorError.value = '';
}

function openEditor(book?: StudioBook): void {
  editingBookId.value = book?.id || '';
  currentBook.value = book || null;
  Object.assign(form, {
    title: book?.title || '',
    image: book?.image || '',
    publishedDate: book?.publishedDate || '',
    link: book?.link || '',
    fileStoragePath: book?.fileStoragePath || '',
    authorOrEditor: book?.authorOrEditor || '',
    edition: book?.edition || '',
    category: book?.category || '',
    pageCount: book?.pageCount || 0,
    fileSizeMb: book?.fileSizeMb || 0,
    description: book?.description || '',
  });
  sourceTab.value = book ? (book.fileProvider === 'supabase-storage' ? 'upload' : 'url') : 'upload';
  pendingPdf.value = null;
  pdfNotice.value = '';
  pdfError.value = '';
  coverDeleteUrl.value = '';
  coverMeta.value = {};
  coverTouched.value = false;
  editorError.value = '';
  uploader.clearError();
  editorOpen.value = true;
}

function closeEditor(): void {
  if (!saving.value && !imageUploading.value) editorOpen.value = false;
}

function markCoverChanged(): void {
  coverTouched.value = true;
  coverDeleteUrl.value = '';
  coverMeta.value = {};
}

async function coverFileChanged(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file || imageUploading.value) return;
  uploader.clearError();
  try {
    const result = await uploader.upload(file);
    form.image = result.url;
    coverDeleteUrl.value = result.delete_url;
    coverMeta.value = result.image_meta;
    coverTouched.value = true;
    editorError.value = '';
  } catch (cause) {
    editorError.value = messageOf(cause);
    if (cause instanceof ApiError && cause.status === 401) authRequired.value = true;
  } finally {
    input.value = '';
  }
}

function clearCover(): void {
  if (imageUploading.value || saving.value) return;
  form.image = '';
  markCoverChanged();
}

function restorePdfSelection(): void {
  if (currentBook.value?.fileProvider === 'supabase-storage') {
    form.fileStoragePath = currentBook.value.fileStoragePath;
    form.link = currentBook.value.link;
    form.fileSizeMb = currentBook.value.fileSizeMb;
  } else {
    form.fileStoragePath = '';
    form.link = '';
    form.fileSizeMb = 0;
  }
}

function pdfChanged(event: Event): void {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  const validationError = pdfFileError(file);
  if (validationError) {
    pendingPdf.value = null;
    restorePdfSelection();
    pdfError.value = validationError;
    pdfNotice.value = '';
    return;
  }
  pendingPdf.value = file;
  pdfError.value = '';
  pdfNotice.value = `${file.name} is ready. It will upload when you save this book.`;
  form.fileSizeMb = Math.round((file.size / (1024 * 1024) + Number.EPSILON) * 100) / 100;
}

function clearPendingPdf(): void {
  if (saving.value) return;
  pendingPdf.value = null;
  pdfNotice.value = '';
  pdfError.value = '';
  restorePdfSelection();
}

async function saveBook(): Promise<void> {
  if (saving.value || imageUploading.value) return;
  if (!form.title.trim()) {
    editorError.value = 'Book title is required.';
    return;
  }
  if (sourceTab.value === 'url' && !form.link.trim()) {
    editorError.value = 'Enter an external PDF URL or choose Upload PDF.';
    return;
  }
  if (sourceTab.value === 'upload' && !pendingPdf.value && !keepingStoredPdf.value) {
    editorError.value = 'Choose a PDF to upload.';
    return;
  }
  if (!Number.isFinite(Number(form.pageCount)) || Number(form.pageCount) < 0 || !Number.isInteger(Number(form.pageCount))) {
    editorError.value = 'Page count must be a non-negative whole number.';
    return;
  }
  if (!Number.isFinite(Number(form.fileSizeMb)) || Number(form.fileSizeMb) < 0) {
    editorError.value = 'File size must be a non-negative number.';
    return;
  }

  const editing = Boolean(editingBookId.value);
  const id = editingBookId.value;
  let uploaded: StudioPdfUploadResult | null = null;
  let recordSaved = false;
  saving.value = true;
  editorError.value = '';
  try {
    if (sourceTab.value === 'upload' && pendingPdf.value) {
      uploaded = await uploadStudioPdf(pendingPdf.value);
      form.fileStoragePath = uploaded.path;
      form.link = uploaded.publicUrl;
      form.fileSizeMb = uploaded.fileSizeMb;
    }

    const payload: StudioBookInput = {
      title: form.title.trim(),
      image: form.image.trim(),
      publishedDate: form.publishedDate || null,
      authorOrEditor: form.authorOrEditor.trim(),
      edition: form.edition.trim(),
      category: form.category.trim(),
      pageCount: Number(form.pageCount),
      fileSizeMb: Number(form.fileSizeMb),
      description: form.description.trim(),
    };
    if (!editing || coverTouched.value) {
      payload.imgbbDeleteUrl = coverDeleteUrl.value;
      payload.imageMeta = coverMeta.value;
    }

    if (sourceTab.value === 'url') {
      payload.fileProvider = 'url';
      payload.link = form.link.trim();
      payload.fileStoragePath = '';
    } else if (uploaded) {
      payload.fileProvider = 'supabase-storage';
      payload.fileStoragePath = uploaded.path;
      payload.link = uploaded.publicUrl;
      payload.fileSizeMb = uploaded.fileSizeMb;
    } else {
      payload.fileProvider = 'supabase-storage';
      payload.fileStoragePath = currentBook.value?.fileStoragePath || form.fileStoragePath;
      payload.link = currentBook.value?.link || form.link;
    }

    if (editing) await studioApi.updateBook(id, payload);
    else await studioApi.createBook(payload);
    recordSaved = true;
    editorOpen.value = false;
    pendingPdf.value = null;
    await load();
    notify(editing ? 'Book updated.' : 'Book created.', { tone: 'success' });
  } catch (cause) {
    if (uploaded && !recordSaved) {
      await discardStudioPdf(uploaded.path);
      if (currentBook.value) {
        form.fileStoragePath = currentBook.value.fileStoragePath;
        form.link = currentBook.value.link;
        form.fileSizeMb = currentBook.value.fileSizeMb;
      } else {
        form.fileStoragePath = '';
        form.link = '';
        form.fileSizeMb = 0;
      }
    }
    const message = messageOf(cause);
    editorError.value = message;
    notify(message, { tone: 'error', duration: 7000 });
    if (cause instanceof ApiError && cause.status === 401) authRequired.value = true;
  } finally {
    saving.value = false;
  }
}

const deleteTarget = ref<StudioBook | null>(null);
const deleting = ref(false);
const deleteError = ref('');

function requestDelete(book: StudioBook): void {
  deleteError.value = '';
  deleteTarget.value = book;
}

async function confirmDelete(): Promise<void> {
  const target = deleteTarget.value;
  if (!target || deleting.value) return;
  deleting.value = true;
  deleteError.value = '';
  try {
    const result = await studioApi.removeBook(target.id);
    books.value = books.value.filter((book) => book.id !== target.id);
    deleteTarget.value = null;
    if (result.storageDeleted === false) {
      notify(`“${target.title}” was deleted, but its PDF could not be removed from Storage.`, { tone: 'warning', duration: 8000 });
    } else {
      notify(`“${target.title}” was deleted.`, { tone: 'success' });
    }
  } catch (cause) {
    const message = messageOf(cause);
    if (cause instanceof ApiError && cause.status === 401) {
      authRequired.value = true;
      deleteTarget.value = null;
    } else {
      deleteError.value = message;
      notify(message, { tone: 'error', duration: 7000 });
    }
  } finally {
    deleting.value = false;
  }
}

onMounted(load);
</script>

<template>
  <StudioShell active="books">
    <section aria-labelledby="books-heading">
      <div class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p class="text-xs font-bold uppercase tracking-[0.16em] text-brand">Library management</p>
          <h2 id="books-heading" class="mt-1 text-2xl font-extrabold text-ink sm:text-3xl">Books</h2>
          <p class="mt-2 max-w-2xl text-sm text-muted sm:text-base">List, create, edit, and delete PDF books in Supabase. Changes appear in the existing public Books and reader pages.</p>
        </div>
        <div class="flex flex-wrap gap-2 self-start sm:self-auto">
          <button type="button" class="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-bold text-accentink transition hover:opacity-90 disabled:opacity-60" :disabled="loading || authRequired" @click="openEditor()"><i class="fa-solid fa-plus" aria-hidden="true"></i> New book</button>
          <button type="button" class="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-bold text-ink transition hover:border-brand hover:text-brand disabled:opacity-60" :disabled="loading" @click="load"><i :class="['fa-solid', loading ? 'fa-spinner fa-spin' : 'fa-rotate']" aria-hidden="true"></i> Refresh</button>
        </div>
      </div>

      <div v-if="error" class="mt-5 flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 sm:flex-row sm:items-center sm:justify-between" role="alert">
        <span>{{ error }}</span><button type="button" class="self-start rounded-lg border border-red-200 px-3 py-1.5 text-xs font-bold" @click="load">Try again</button>
      </div>

      <div v-if="authRequired" class="mt-6 rounded-2xl border border-line bg-surface p-8 text-center shadow-card">
        <span class="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-soft text-2xl text-brand"><i class="fa-solid fa-lock" aria-hidden="true"></i></span>
        <h3 class="mt-4 text-xl font-extrabold text-ink">Editorial sign-in required</h3>
        <p class="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">Your Studio session is missing or has expired. Book management requires the Books permission.</p>
        <a href="/dashboard/" class="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-bold text-accentink transition hover:opacity-90"><i class="fa-solid fa-right-to-bracket" aria-hidden="true"></i> Open editorial login</a>
      </div>

      <div v-else-if="loading" class="mt-6 grid min-h-64 place-items-center rounded-2xl border border-line bg-surface text-muted shadow-card" role="status"><span><i class="fa-solid fa-spinner fa-spin mr-2 text-brand" aria-hidden="true"></i>Loading books…</span></div>

      <template v-else>
        <div class="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p class="text-sm font-semibold text-muted"><span class="font-extrabold text-ink">{{ books.length }}</span> book{{ books.length === 1 ? '' : 's' }} in Supabase</p>
          <label class="relative block w-full max-w-sm">
            <span class="sr-only">Search books</span><i class="fa-solid fa-magnifying-glass pointer-events-none absolute left-3 top-3.5 text-muted" aria-hidden="true"></i>
            <input v-model="query" type="search" placeholder="Search books…" class="min-h-11 w-full rounded-xl border border-line bg-background pl-10 pr-3 text-sm text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20" />
          </label>
        </div>

        <div v-if="filteredBooks.length" class="mt-4">
          <DataTable :columns="columns" :rows="filteredBooks" :sort-key="sortKey" :sort-direction="sortDirection" @sort="sortBy">
            <template #image="{ row }">
              <img v-if="row.image" :src="row.image" :alt="`${row.title} cover`" loading="lazy" referrerpolicy="no-referrer" class="h-16 w-12 rounded-lg border border-line bg-soft object-cover" />
              <span v-else class="grid h-16 w-12 place-items-center rounded-lg bg-soft text-xl text-brand" aria-label="No cover"><i class="fa-solid fa-book" aria-hidden="true"></i></span>
            </template>
            <template #title="{ row }"><div><p class="font-bold text-ink">{{ row.title }}</p><p v-if="row.authorOrEditor" class="mt-0.5 text-xs font-normal text-muted">{{ row.authorOrEditor }}</p></div></template>
            <template #edition="{ row }"><span class="text-sm text-ink2">{{ row.edition || '—' }}</span></template>
            <template #category="{ row }"><span class="text-sm text-muted">{{ row.category || '—' }}</span></template>
            <template #fileProvider="{ row }"><span class="inline-flex rounded-full px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wide" :class="row.fileProvider === 'supabase-storage' ? 'bg-emerald-100 text-emerald-700' : 'bg-soft text-muted'">{{ row.fileProvider === 'supabase-storage' ? 'Supabase PDF' : 'External URL' }}</span></template>
            <template #pageCount="{ row }"><span class="whitespace-nowrap text-sm text-ink2">{{ row.pageCount || '—' }}<span v-if="row.fileSizeMb" class="block text-xs text-muted">{{ row.fileSizeMb }} MB</span></span></template>
            <template #publishedDate="{ row }"><span class="whitespace-nowrap text-xs text-muted">{{ formatDate(row.publishedDate) }}</span></template>
            <template #actions="{ row }">
              <div class="flex items-center justify-end gap-2">
                <button type="button" class="min-h-9 rounded-lg border border-line px-3 text-xs font-bold text-ink transition hover:border-brand hover:text-brand" :aria-label="`Edit ${row.title}`" @click="openEditor(row)"><i class="fa-solid fa-pen mr-1" aria-hidden="true"></i>Edit</button>
                <router-link :to="`/read_pdf/${row.id}`" class="inline-flex min-h-9 items-center rounded-lg px-2 text-xs font-bold text-link hover:underline" :aria-label="`Open ${row.title} in the public reader`"><i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i></router-link>
                <button type="button" class="min-h-9 rounded-lg border border-red-200 px-3 text-xs font-bold text-red-600 transition hover:bg-red-50" :aria-label="`Delete ${row.title}`" @click="requestDelete(row)"><i class="fa-regular fa-trash-can mr-1" aria-hidden="true"></i>Delete</button>
              </div>
            </template>
          </DataTable>
        </div>
        <div v-else class="mt-4 grid min-h-56 place-items-center rounded-2xl border border-dashed border-line bg-surface p-8 text-center"><div><i class="fa-solid fa-book-open text-3xl text-brand" aria-hidden="true"></i><h3 class="mt-3 text-lg font-bold text-ink">No books found</h3><p class="mt-1 text-sm text-muted">Try another search or add a book.</p></div></div>
      </template>
    </section>

    <div v-if="editorOpen" class="fixed inset-0 z-[100] grid place-items-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-sm sm:p-6" role="presentation" @click.self="closeEditor">
      <section role="dialog" aria-modal="true" aria-labelledby="book-editor-title" class="max-h-[calc(100vh-2rem)] w-full max-w-5xl overflow-y-auto rounded-2xl border border-line bg-surface p-5 shadow-2xl sm:p-8">
        <div class="flex items-start justify-between gap-4">
          <div><p class="text-xs font-bold uppercase tracking-[0.16em] text-brand">PDF library</p><h3 id="book-editor-title" class="mt-1 text-xl font-extrabold text-ink sm:text-2xl">{{ editingBookId ? 'Edit book' : 'New book' }}</h3></div>
          <button type="button" class="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-muted hover:bg-soft hover:text-brand" aria-label="Close book editor" :disabled="saving || imageUploading" @click="closeEditor"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
        </div>
        <form class="mt-6 grid gap-5" @submit.prevent="saveBook">
          <label class="grid gap-2 text-sm font-bold text-ink">Book title<input v-model="form.title" required maxlength="250" class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" /></label>
          <div class="grid gap-4 md:grid-cols-2">
            <label class="grid gap-2 text-sm font-bold text-ink">Author / editor<input v-model="form.authorOrEditor" maxlength="250" class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" /></label>
            <label class="grid gap-2 text-sm font-bold text-ink">Edition<input v-model="form.edition" maxlength="200" class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" /></label>
            <label class="grid gap-2 text-sm font-bold text-ink">Category<input v-model="form.category" maxlength="200" class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" /></label>
            <label class="grid gap-2 text-sm font-bold text-ink">Publication date<input v-model="form.publishedDate" type="date" class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" /></label>
            <label class="grid gap-2 text-sm font-bold text-ink">Page count<input v-model.number="form.pageCount" type="number" min="0" step="1" class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" /></label>
            <label class="grid gap-2 text-sm font-bold text-ink">File size (MB)<input v-model.number="form.fileSizeMb" type="number" min="0" step="0.01" :disabled="sourceTab === 'upload'" class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 disabled:opacity-60" /></label>
          </div>

          <div class="grid gap-3 rounded-2xl border border-line bg-soft/40 p-4">
            <span class="text-sm font-bold text-ink">Book cover</span>
            <div class="grid gap-4 sm:grid-cols-[120px_minmax(0,1fr)] sm:items-start">
              <div class="grid h-40 w-full place-items-center overflow-hidden rounded-xl border border-line bg-soft text-muted sm:w-30">
                <img v-if="form.image" :src="form.image" alt="Book cover preview" referrerpolicy="no-referrer" class="h-full w-full object-cover" />
                <i v-else class="fa-solid fa-book text-4xl" aria-hidden="true"></i>
              </div>
              <div class="grid gap-3">
                <label class="grid gap-2 text-sm font-semibold text-ink2">Cover image URL<input v-model="form.image" type="url" maxlength="2048" placeholder="https://…" class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" :disabled="imageUploading || saving" @input="markCoverChanged" /></label>
                <label class="grid gap-2 text-sm font-semibold text-ink2">Or upload a cover<input type="file" accept="image/jpeg,image/png,image/webp" class="w-full rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink file:mr-3 file:rounded-lg file:border-0 file:bg-soft file:px-3 file:py-2 file:font-bold file:text-ink2" :disabled="imageUploading || saving" @change="coverFileChanged" /></label>
                <p class="text-xs font-normal text-muted">JPG, PNG, or WebP. The existing uploader compresses images before upload.</p>
                <button v-if="form.image" type="button" class="self-start min-h-9 rounded-lg border border-red-200 px-3 text-xs font-bold text-red-600 hover:bg-red-50 disabled:opacity-60" :disabled="imageUploading || saving" @click="clearCover"><i class="fa-regular fa-trash-can mr-1" aria-hidden="true"></i>Remove cover</button>
                <p v-if="imageUploading" class="text-xs font-normal text-brand" role="status"><i class="fa-solid fa-spinner fa-spin mr-1" aria-hidden="true"></i>Compressing and uploading cover…</p>
                <p v-if="imageError" class="text-xs font-normal text-red-600" role="alert">{{ imageError }}</p>
              </div>
            </div>
          </div>

          <div class="grid gap-3">
            <span class="text-sm font-bold text-ink">PDF file</span>
            <div class="flex w-full max-w-md rounded-xl border border-line bg-soft p-1" role="tablist" aria-label="PDF source">
              <button v-for="tab in sourceTabs" :id="`book-source-tab-${tab.id}`" :key="tab.id" type="button" role="tab" :aria-selected="sourceTab === tab.id" :aria-controls="`book-source-panel-${tab.id}`" :tabindex="sourceTab === tab.id ? 0 : -1" :disabled="saving" class="min-h-10 flex-1 rounded-lg px-3 text-xs font-bold transition focus:outline-none focus:ring-2 focus:ring-brand disabled:opacity-60" :class="sourceTab === tab.id ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'" @click="selectSource(tab.id)" @keydown.left.prevent="selectSource(tab.id === 'upload' ? 'url' : 'upload')" @keydown.right.prevent="selectSource(tab.id === 'upload' ? 'url' : 'upload')">{{ tab.label }}</button>
            </div>

            <div v-if="sourceTab === 'upload'" id="book-source-panel-upload" role="tabpanel" aria-labelledby="book-source-tab-upload" class="grid gap-3 rounded-xl border border-line bg-background p-4">
              <label class="grid gap-2 text-sm font-semibold text-ink2">Choose PDF<input type="file" accept="application/pdf,.pdf" class="w-full rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink file:mr-3 file:rounded-lg file:border-0 file:bg-soft file:px-3 file:py-2 file:font-bold file:text-ink2" :disabled="saving" @change="pdfChanged" /></label>
              <p class="text-xs font-normal text-muted">PDF only, up to 32 MB. The file uploads to the existing Supabase pdf-books bucket when you save.</p>
              <p v-if="keepingStoredPdf && !pendingPdf" class="text-xs font-normal text-muted">Keeping the current PDF. Choose a new file to replace it on Save.</p>
              <p v-if="pendingPdf" class="text-xs font-semibold text-emerald-700" role="status">{{ pdfNotice }}</p>
              <button v-if="pendingPdf" type="button" class="self-start min-h-9 rounded-lg border border-line px-3 text-xs font-bold text-ink hover:bg-soft disabled:opacity-60" :disabled="saving" @click="clearPendingPdf">Clear selected file</button>
              <p v-if="pdfError" class="text-xs font-normal text-red-600" role="alert">{{ pdfError }}</p>
              <a v-if="keepingStoredPdf && !pendingPdf && form.link" :href="form.link" target="_blank" rel="noopener noreferrer" class="self-start text-xs font-bold text-link hover:underline"><i class="fa-solid fa-arrow-up-right-from-square mr-1" aria-hidden="true"></i>Open current PDF</a>
            </div>
            <div v-else id="book-source-panel-url" role="tabpanel" aria-labelledby="book-source-tab-url" class="grid gap-2 rounded-xl border border-line bg-background p-4">
              <label class="grid gap-2 text-sm font-semibold text-ink2">External PDF URL<input v-model="form.link" type="url" maxlength="2048" placeholder="https://example.com/book.pdf" class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" :disabled="saving" /></label>
              <p class="text-xs font-normal text-muted">Use a public HTTP(S) PDF URL. External files are not uploaded or size-checked by Supabase.</p>
            </div>
          </div>

          <label class="grid gap-2 text-sm font-bold text-ink">Description<textarea v-model="form.description" rows="5" maxlength="10000" placeholder="A short description of this book…" class="rounded-xl border border-line bg-background px-3 py-2 font-normal leading-6 text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"></textarea></label>
          <p v-if="editorError" class="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700" role="alert">{{ editorError }}</p>
          <div class="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" class="min-h-11 rounded-xl border border-line px-4 text-sm font-bold text-ink hover:bg-soft disabled:opacity-60" :disabled="saving || imageUploading" @click="closeEditor">Cancel</button>
            <button type="submit" class="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand px-5 text-sm font-bold text-accentink disabled:opacity-60" :disabled="saving || imageUploading"><i :class="['fa-solid', saving ? 'fa-spinner fa-spin' : 'fa-floppy-disk']" aria-hidden="true"></i>{{ saving ? 'Saving…' : 'Save book' }}</button>
          </div>
        </form>
      </section>
    </div>
    <div v-if="deleteTarget" class="fixed inset-0 z-[100] grid place-items-center bg-slate-950/60 p-4 backdrop-blur-sm" role="presentation" @click.self="!deleting && (deleteTarget = null)">
      <section role="alertdialog" aria-modal="true" aria-labelledby="delete-book-title" aria-describedby="delete-book-description" class="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-2xl">
        <span class="grid h-12 w-12 place-items-center rounded-xl bg-red-100 text-xl text-red-600"><i class="fa-regular fa-trash-can" aria-hidden="true"></i></span>
        <h2 id="delete-book-title" class="mt-4 text-xl font-extrabold text-ink">Delete this book?</h2>
        <p id="delete-book-description" class="mt-2 text-sm leading-6 text-muted"><strong class="text-ink">“{{ deleteTarget.title }}”</strong> will be removed from the public library. Its uploaded PDF will also be removed when possible.</p>
        <p v-if="deleteTarget.fileProvider === 'supabase-storage'" class="mt-3 rounded-xl bg-soft p-3 text-xs leading-5 text-muted">If Storage cleanup is unavailable, the book record will still be deleted and you will receive a warning.</p>
        <p v-if="deleteError" class="mt-4 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700" role="alert">{{ deleteError }}</p>
        <div class="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" class="min-h-11 rounded-xl border border-line px-4 text-sm font-bold text-ink hover:bg-soft" :disabled="deleting" @click="deleteTarget = null">Cancel</button><button type="button" class="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 text-sm font-bold text-white transition hover:bg-red-700 disabled:opacity-60" :disabled="deleting" @click="confirmDelete"><i :class="['fa-regular', deleting ? 'fa-spinner fa-spin' : 'fa-trash-can']" aria-hidden="true"></i>{{ deleting ? 'Deleting…' : 'Yes, delete book' }}</button></div>
      </section>
    </div>
  </StudioShell>
</template>
