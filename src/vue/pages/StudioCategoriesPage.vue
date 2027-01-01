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
import type { StudioCategory, StudioCategoryInput } from '../types';

useMeta(() => ({ title: 'Categories', path: '/studio/categories', noindex: true }));

const categories = ref<StudioCategory[]>([]);
const loading = ref(true);
const error = ref('');
const authRequired = ref(false);
const query = ref('');
const sortKey = ref('title');
const sortDirection = ref<'asc' | 'desc'>('asc');
const { notify } = useToast();

const columns: DataTableColumn[] = [
  { key: 'thumbnail', label: 'Cover' },
  { key: 'title', label: 'Title', sortable: true },
  { key: 'slug', label: 'Slug', sortable: true },
  { key: 'subTitle', label: 'Subtitle' },
  { key: 'iconName', label: 'Icon' },
  { key: 'actions', label: 'Action', class: 'text-right' },
];

const filteredCategories = computed(() => {
  const term = query.value.trim().toLocaleLowerCase();
  const direction = sortDirection.value === 'asc' ? 1 : -1;
  return categories.value
    .filter((category) => {
      if (!term) return true;
      return [category.title, category.slug, category.subTitle, category.iconName]
        .some((value) => value.toLocaleLowerCase().includes(term));
    })
    .sort((left, right) => {
      const a = String(left[sortKey.value as keyof StudioCategory] ?? '');
      const b = String(right[sortKey.value as keyof StudioCategory] ?? '');
      return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }) * direction;
    });
});

function sortBy(key: string): void {
  if (!['title', 'slug'].includes(key)) return;
  if (sortKey.value === key) sortDirection.value = sortDirection.value === 'asc' ? 'desc' : 'asc';
  else {
    sortKey.value = key;
    sortDirection.value = 'asc';
  }
}

function messageOf(cause: unknown): string {
  if (cause instanceof ApiError || cause instanceof Error) return cause.message;
  return 'The category request could not be completed.';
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
    const result = await studioApi.categories();
    categories.value = result.items;
  } catch (cause) {
    if (cause instanceof ApiError && cause.status === 401) authRequired.value = true;
    else error.value = messageOf(cause);
  } finally {
    loading.value = false;
  }
}

const editorOpen = ref(false);
const editingCategoryId = ref('');
const saving = ref(false);
const editorError = ref('');
const form = reactive<Required<StudioCategoryInput>>({
  title: '',
  slug: '',
  subTitle: '',
  iconName: 'layer-group',
  thumbnail: '',
});
const uploader = useImgbbUploader(studioApi.uploadImage);
const imageUploading = computed(() => uploader.uploading.value);
const imageNotice = ref('');
const imageError = ref('');

function iconClass(name: string): string {
  return `fa-${name || 'layer-group'}`;
}

function categorySlug(value: string): string {
  const clean = value
    .normalize('NFKC')
    .toLocaleLowerCase()
    .replace(/[’'`]/g, '')
    .replace(/[^\p{Letter}\p{Mark}\p{Number}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
  return Array.from(clean).slice(0, 180).join('').replace(/-+$/g, '');
}

function openEditor(category?: StudioCategory): void {
  editingCategoryId.value = category?.id || '';
  Object.assign(form, {
    title: category?.title || '',
    slug: category?.slug || '',
    subTitle: category?.subTitle || '',
    iconName: category?.iconName || 'layer-group',
    thumbnail: category?.thumbnail || '',
  });
  editorError.value = '';
  imageNotice.value = '';
  imageError.value = '';
  uploader.clearError();
  editorOpen.value = true;
}

function closeEditor(): void {
  if (!saving.value && !imageUploading.value) editorOpen.value = false;
}

function generateSlug(): void {
  const slug = categorySlug(form.title);
  if (!slug) {
    editorError.value = 'Enter a title with a letter or number before generating a slug.';
    return;
  }
  form.slug = slug;
  editorError.value = '';
}

async function thumbnailChanged(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file || imageUploading.value) return;
  imageError.value = '';
  imageNotice.value = '';
  try {
    const result = await uploader.upload(file);
    form.thumbnail = result.url;
    imageNotice.value = 'Image uploaded. Save the category to keep it.';
  } catch (cause) {
    imageError.value = messageOf(cause);
    if (cause instanceof ApiError && cause.status === 401) authRequired.value = true;
  } finally {
    input.value = '';
  }
}

function imageUrlChanged(): void {
  imageNotice.value = '';
  imageError.value = '';
}

function clearThumbnail(): void {
  if (imageUploading.value || saving.value) return;
  form.thumbnail = '';
  imageNotice.value = 'Click Save category to remove the current image.';
  imageError.value = '';
}

async function saveCategory(): Promise<void> {
  if (saving.value) return;
  if (imageUploading.value) {
    editorError.value = 'Wait for the category image upload to finish before saving.';
    return;
  }
  const title = form.title.trim();
  if (!title) {
    editorError.value = 'Category title is required.';
    return;
  }
  const slug = form.slug.trim() || categorySlug(title);
  if (!slug) {
    editorError.value = 'Category slug must contain a letter or number.';
    return;
  }
  const iconName = form.iconName.trim() || 'layer-group';
  if (!/^[a-z0-9-]+$/i.test(iconName)) {
    editorError.value = 'Use a Font Awesome icon name such as layer-group.';
    return;
  }

  const editing = Boolean(editingCategoryId.value);
  const id = editingCategoryId.value;
  const payload: StudioCategoryInput = {
    title,
    slug,
    subTitle: form.subTitle.trim(),
    iconName,
    thumbnail: form.thumbnail.trim(),
  };
  saving.value = true;
  editorError.value = '';
  try {
    if (editing) await studioApi.updateCategory(id, payload);
    else await studioApi.createCategory(payload);
    editorOpen.value = false;
    await load();
    notify(editing ? 'Category updated.' : 'Category created.', { tone: 'success' });
  } catch (cause) {
    const message = messageOf(cause);
    editorError.value = message;
    notify(message, { tone: 'error', duration: 7000 });
    if (cause instanceof ApiError && cause.status === 401) authRequired.value = true;
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>

<template>
  <StudioShell active="categories">
    <section aria-labelledby="categories-heading">
      <div class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p class="text-xs font-bold uppercase tracking-[0.16em] text-brand">Content organization</p>
          <h2 id="categories-heading" class="mt-1 text-2xl font-extrabold text-ink sm:text-3xl">Categories</h2>
          <p class="mt-2 max-w-2xl text-sm text-muted sm:text-base">List, create, and edit category details through the protected Studio API.</p>
        </div>
        <div class="flex flex-wrap gap-2 self-start sm:self-auto">
          <button type="button" class="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-bold text-accentink transition hover:opacity-90 disabled:opacity-60" :disabled="loading || authRequired" @click="openEditor()"><i class="fa-solid fa-plus" aria-hidden="true"></i> New category</button>
          <button type="button" class="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-bold text-ink transition hover:border-brand hover:text-brand disabled:opacity-60" :disabled="loading" @click="load"><i :class="['fa-solid', loading ? 'fa-spinner fa-spin' : 'fa-rotate']" aria-hidden="true"></i> Refresh</button>
        </div>
      </div>

      <div v-if="error" class="mt-5 flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 sm:flex-row sm:items-center sm:justify-between" role="alert">
        <span>{{ error }}</span><button type="button" class="self-start rounded-lg border border-red-200 px-3 py-1.5 text-xs font-bold" @click="load">Try again</button>
      </div>

      <div v-if="authRequired" class="mt-6 rounded-2xl border border-line bg-surface p-8 text-center shadow-card">
        <span class="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-soft text-2xl text-brand"><i class="fa-solid fa-lock" aria-hidden="true"></i></span>
        <h3 class="mt-4 text-xl font-extrabold text-ink">Editorial sign-in required</h3>
        <p class="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">Your Studio session is missing or has expired. Category management requires the Categories editor permission.</p>
        <a href="/dashboard/" class="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-bold text-accentink transition hover:opacity-90"><i class="fa-solid fa-right-to-bracket" aria-hidden="true"></i> Open editorial login</a>
      </div>

      <div v-else-if="loading" class="mt-6 grid min-h-64 place-items-center rounded-2xl border border-line bg-surface text-muted shadow-card" role="status"><span><i class="fa-solid fa-spinner fa-spin mr-2 text-brand" aria-hidden="true"></i>Loading categories…</span></div>

      <template v-else>
        <div class="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p class="text-sm font-semibold text-muted"><span class="font-extrabold text-ink">{{ categories.length }}</span> categor{{ categories.length === 1 ? 'y' : 'ies' }} in Supabase</p>
          <label class="relative block w-full max-w-sm">
            <span class="sr-only">Search categories</span><i class="fa-solid fa-magnifying-glass pointer-events-none absolute left-3 top-3.5 text-muted" aria-hidden="true"></i>
            <input v-model="query" type="search" placeholder="Search categories…" class="min-h-11 w-full rounded-xl border border-line bg-background pl-10 pr-3 text-sm text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20" />
          </label>
        </div>

        <div v-if="filteredCategories.length" class="mt-4">
          <DataTable :columns="columns" :rows="filteredCategories" :sort-key="sortKey" :sort-direction="sortDirection" @sort="sortBy">
            <template #thumbnail="{ row }">
              <img v-if="row.thumbnail" :src="row.thumbnail" :alt="`${row.title} category cover`" loading="lazy" referrerpolicy="no-referrer" class="h-14 w-20 rounded-xl border border-line bg-soft object-cover" />
              <span v-else class="grid h-14 w-20 place-items-center rounded-xl bg-soft text-xl text-brand" aria-label="No category cover"><i :class="['fa-solid', iconClass(row.iconName)]" aria-hidden="true"></i></span>
            </template>
            <template #title="{ row }"><span class="font-bold text-ink">{{ row.title || 'Untitled category' }}</span></template>
            <template #slug="{ row }"><code class="rounded-lg bg-soft px-2 py-1 text-xs text-ink2">{{ row.slug }}</code></template>
            <template #subTitle="{ row }"><span class="text-sm text-muted">{{ row.subTitle || '—' }}</span></template>
            <template #iconName="{ row }"><span class="inline-flex items-center gap-2 text-sm text-ink2"><i :class="['fa-solid', iconClass(row.iconName)]" aria-hidden="true"></i><code>{{ row.iconName }}</code></span></template>
            <template #actions="{ row }">
              <button type="button" class="ml-auto grid h-10 w-10 place-items-center rounded-xl border border-line bg-soft text-ink2 transition hover:border-brand hover:bg-brand hover:text-accentink focus:outline-none focus:ring-2 focus:ring-brand" :aria-label="`Edit ${row.title}`" :title="`Edit ${row.title}`" @click="openEditor(row)"><i class="fa-solid fa-pen" aria-hidden="true"></i><span class="sr-only">Edit {{ row.title }}</span></button>
            </template>
          </DataTable>
        </div>
        <div v-else class="mt-4 rounded-2xl border border-line bg-surface p-8 text-center shadow-card"><div><i class="fa-solid fa-layer-group text-3xl text-brand" aria-hidden="true"></i><h3 class="mt-3 text-lg font-bold text-ink">No categories found</h3><p class="mt-1 text-sm text-muted">Try another search or add a category.</p></div></div>
      </template>
    </section>

    <div v-if="editorOpen" class="fixed inset-0 z-[100] grid place-items-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-sm sm:p-6" role="presentation" @click.self="closeEditor">
      <section role="dialog" aria-modal="true" aria-labelledby="category-editor-title" class="max-h-[calc(100vh-2rem)] w-full max-w-3xl overflow-y-auto rounded-2xl border border-line bg-surface p-5 shadow-2xl sm:p-8">
        <div class="flex items-start justify-between gap-4">
          <div><p class="text-xs font-bold uppercase tracking-[0.16em] text-brand">Category details</p><h3 id="category-editor-title" class="mt-1 text-xl font-extrabold text-ink sm:text-2xl">{{ editingCategoryId ? 'Edit category' : 'New category' }}</h3></div>
          <button type="button" class="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-muted hover:bg-soft hover:text-brand" aria-label="Close category editor" :disabled="saving || imageUploading" @click="closeEditor"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
        </div>

        <form class="mt-6 grid gap-5" @submit.prevent="saveCategory">
          <div class="grid gap-4 md:grid-cols-2">
            <label for="category-title" class="grid gap-2 text-sm font-bold text-ink">Title<input id="category-title" v-model="form.title" required maxlength="120" class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" /></label>
            <label for="category-icon" class="grid gap-2 text-sm font-bold text-ink">Icon name<div class="flex items-center gap-3"><span class="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-soft text-xl text-brand"><i :class="['fa-solid', iconClass(form.iconName)]" aria-hidden="true"></i></span><input id="category-icon" v-model="form.iconName" maxlength="80" placeholder="layer-group" class="min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" /></div></label>
          </div>

          <label for="category-slug" class="grid gap-2 text-sm font-bold text-ink">Slug<div class="flex gap-2"><input id="category-slug" v-model="form.slug" maxlength="180" placeholder="Generated from title" class="min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" /><button type="button" class="min-h-11 rounded-xl border border-line px-3 text-xs font-bold text-brand transition hover:bg-soft" @click="generateSlug">Generate</button></div><span class="text-xs font-normal text-muted">Unicode letters and numbers are supported. Leave blank to generate from the title.</span></label>

          <label for="category-subtitle" class="grid gap-2 text-sm font-bold text-ink">Subtitle<textarea id="category-subtitle" v-model="form.subTitle" rows="3" maxlength="500" class="rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"></textarea></label>

          <div class="grid gap-3">
            <span class="text-sm font-bold text-ink">Thumbnail</span>
            <div class="grid gap-4 sm:grid-cols-[160px_minmax(0,1fr)] sm:items-start">
              <div class="grid h-32 w-full place-items-center overflow-hidden rounded-xl border border-line bg-soft text-muted sm:w-40">
                <img v-if="form.thumbnail" :src="form.thumbnail" alt="Category thumbnail preview" referrerpolicy="no-referrer" class="h-full w-full object-cover" />
                <i v-else class="fa-regular fa-image text-4xl" aria-hidden="true"></i>
              </div>
              <div class="grid gap-3">
                <label for="category-thumbnail-url" class="grid gap-2 text-sm font-semibold text-ink2">Image URL<input id="category-thumbnail-url" v-model="form.thumbnail" type="url" maxlength="2048" placeholder="https://…" class="min-h-11 w-full rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" :disabled="imageUploading || saving" @input="imageUrlChanged" /></label>
                <label for="category-thumbnail-file" class="grid gap-2 text-sm font-semibold text-ink2">Upload image<input id="category-thumbnail-file" type="file" accept="image/jpeg,image/png,image/webp" class="w-full rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink file:mr-3 file:rounded-lg file:border-0 file:bg-soft file:px-3 file:py-2 file:font-bold file:text-ink2" :disabled="imageUploading || saving" @change="thumbnailChanged" /></label>
                <p class="text-xs font-normal text-muted">JPG, PNG, or WebP. Save the category after uploading or pasting a URL.</p>
                <p v-if="imageUploading" class="text-xs font-normal text-brand" role="status"><i class="fa-solid fa-spinner fa-spin mr-1" aria-hidden="true"></i>Uploading category image…</p>
                <div><button v-if="form.thumbnail" type="button" class="min-h-9 rounded-lg border border-red-200 px-3 text-xs font-bold text-red-600 transition hover:bg-red-50 disabled:opacity-60" :disabled="imageUploading || saving" @click="clearThumbnail">Clear image</button></div>
                <p v-if="imageNotice" class="text-xs font-normal text-emerald-700" role="status">{{ imageNotice }}</p>
                <p v-if="imageError" class="text-xs font-normal text-red-600" role="alert">{{ imageError }}</p>
              </div>
            </div>
          </div>

          <p class="rounded-xl bg-soft px-4 py-3 text-xs leading-5 text-muted">Changing the title or slug also updates the category labels stored on linked articles. Article content is not changed.</p>
          <p v-if="editorError" class="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700" role="alert">{{ editorError }}</p>
          <div class="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" class="min-h-11 rounded-xl border border-line px-4 text-sm font-bold text-ink hover:bg-soft disabled:opacity-60" :disabled="saving || imageUploading" @click="closeEditor">Cancel</button>
            <button type="submit" class="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand px-5 text-sm font-bold text-accentink disabled:opacity-60" :disabled="saving || imageUploading"><i :class="['fa-solid', saving ? 'fa-spinner fa-spin' : 'fa-floppy-disk']" aria-hidden="true"></i>{{ saving ? 'Saving…' : 'Save category' }}</button>
          </div>
        </form>
      </section>
    </div>
  </StudioShell>
</template>
