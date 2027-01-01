<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import StudioShell from '../components/dashboard/StudioShell.vue';
import VisualWeaverEditor from '../components/VisualWeaverEditor.vue';
import ToggleButton from '../components/ToggleButton.vue';
import Combobox from '../components/Combobox.vue';
import CategoryThumbnailEditor from '../components/dashboard/CategoryThumbnailEditor.vue';
import { useMeta } from '../composables/useMeta';
import { useImgbbUploader } from '../composables/useImgbbUploader';
import { hasStudioSession, studioApi } from '../studio-api';
import { ApiError } from '../api';
import { absoluteUrl } from '../../meta';
import { todayDateInput } from '../../utils';
import { sanitizeHtml } from '../../sanitize';
import type {
  StudioArticle,
  StudioArticleOptions,
  StudioArticleUpdate,
  StudioCategoryOption,
  StudioInlineMedia,
  StudioImageMeta,
  StudioUserArticle,
  StudioUserArticleUpdate,
} from '../types';

const route = useRoute();
const router = useRouter();
const submissionMode = computed(() => route.name === 'studio-user-article-edit');
const isNew = computed(() => !submissionMode.value && (route.name === 'studio-article-new'
  || route.path.replace(/\/+$/, '') === '/studio/articles/new'));
const articleId = computed(() => isNew.value ? '' : String(route.params.id || ''));
const article = ref<StudioArticle | null>(null);
const submission = ref<StudioUserArticle | null>(null);
const loading = ref(true);
const saving = ref(false);
const error = ref('');
const notice = ref('');
const categoryError = ref('');
const categoryCreating = ref(false);
let categoryCreateRequest = 0;
const authRequired = ref(false);
const editorError = ref('');
const options = ref<StudioArticleOptions>({ categories: [], authors: [] });
const tagSuggestions = ref<{ tag: string; count: number }[]>([]);
const tags = ref<string[]>([]);
const inlineMedia = ref<StudioInlineMedia[]>([]);
const slugTouched = ref(false);
const lastUploadedThumbnail = ref('');
const uploader = useImgbbUploader();
// Nested refs are not automatically unwrapped in Vue templates. Expose a
// top-level boolean so Save and progress indicators reflect the actual state.
const imageUploading = computed(() => uploader.uploading.value);

const form = reactive({
  title: '',
  subtitle: '',
  categoryId: '',
  authorId: '',
  publishedDate: '',
  status: 'Draft',
  slug: '',
  image: '',
  imgbbDeleteUrl: '',
  imageMeta: {} as StudioImageMeta,
  seoDescription: '',
  content: '',
  featured: false,
  slider: false,
  special: false,
  writerName: '',
  writerDesignation: '',
  writerEmail: '',
  writerFacebook: '',
  designation: '',
  address: '',
  phone: '',
});

const statusOptions = computed(() => submissionMode.value ? [
  { value: 'Pending', label: 'Pending' },
  { value: 'Reviewed', label: 'Reviewed' },
  { value: 'Approved', label: 'Approved' },
  { value: 'Rejected', label: 'Rejected' },
  { value: 'Published', label: 'Published' },
] : [
  { value: 'Draft', label: 'Draft' },
  { value: 'Publish', label: 'Publish' },
]);
const thumbnailTabs = [
  { id: 'file' as const, label: 'File Upload' },
  { id: 'url' as const, label: 'Upload by URL' },
];
const thumbnailTab = ref<'file' | 'url'>('file');
const uploadContext = ref<'thumbnail' | 'inline' | null>(null);

function selectThumbnailTab(id: 'file' | 'url', focus = false): void {
  thumbnailTab.value = id;
  if (focus && typeof document !== 'undefined') {
    void nextTick(() => document.getElementById(`thumbnail-tab-${id}`)?.focus());
  }
}

const categoryOptions = computed(() => {
  const items = [
    { value: '', label: 'Uncategorized' },
    ...options.value.categories.map((category) => ({ value: category.id, label: category.title })),
  ];
  if (form.categoryId && !items.some((item) => item.value === form.categoryId)) {
    items.push({ value: form.categoryId, label: article.value?.category || form.categoryId });
  }
  return items;
});

const canManageCategories = computed(() => options.value.canManageCategories === true);
const selectedCategory = computed(() => options.value.categories.find((category) => category.id === form.categoryId));

function categoryUpdated(updated: StudioCategoryOption): void {
  options.value = {
    ...options.value,
    categories: options.value.categories.map((category) => category.id === updated.id ? { ...category, ...updated } : category),
  };
}

const authorOptions = computed(() => {
  const items = [
    { value: '', label: 'Unassigned', image: '' },
    ...options.value.authors.map((author) => ({ value: author.id, label: author.title, image: author.image })),
  ];
  if (form.authorId && !items.some((item) => item.value === form.authorId)) {
    items.push({ value: form.authorId, label: article.value?.author || form.authorId, image: article.value?.authorImage || '' });
  }
  return items;
});

const tagOptions = computed(() => tagSuggestions.value.map((item) => ({
  value: item.tag,
  label: item.tag,
  count: item.count,
})));

useMeta(() => ({
  title: submissionMode.value
    ? `Edit ${article.value?.title || 'user article'}`
    : isNew.value ? 'New article' : article.value ? `Edit ${article.value.title}` : 'Edit article',
  path: submissionMode.value
    ? `/studio/user-articles/${articleId.value}/edit`
    : isNew.value ? '/studio/articles/new' : `/studio/articles/${articleId.value}/edit`,
  noindex: true,
}));

function messageOf(cause: unknown): string {
  if (cause instanceof ApiError) return cause.message;
  if (cause instanceof Error) return cause.message;
  return 'The article request could not be completed.';
}

async function createCategory(rawTitle: string): Promise<void> {
  const title = rawTitle.normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!title || categoryCreating.value) return;
  const existing = options.value.categories.find((category) => category.title.toLocaleLowerCase() === title.toLocaleLowerCase());
  if (existing) {
    form.categoryId = existing.id;
    categoryError.value = '';
    return;
  }
  if (!canManageCategories.value) {
    categoryError.value = 'Your account does not have permission to create categories.';
    return;
  }

  const request = ++categoryCreateRequest;
  categoryCreating.value = true;
  categoryError.value = '';
  try {
    const created = await studioApi.createCategory({ title });
    if (request !== categoryCreateRequest) return;
    options.value = {
      ...options.value,
      categories: [...options.value.categories.filter((category) => category.id !== created.id), created],
    };
    form.categoryId = created.id;
    notice.value = `Category “${created.title}” created.`;
  } catch (cause) {
    if (request === categoryCreateRequest) categoryError.value = messageOf(cause);
  } finally {
    if (request === categoryCreateRequest) categoryCreating.value = false;
  }
}

function resetForm(): void {
  categoryCreateRequest += 1;
  categoryCreating.value = false;
  categoryError.value = '';
  article.value = null;
  submission.value = null;
  Object.assign(form, {
    title: '', subtitle: '', categoryId: '', authorId: '', publishedDate: isNew.value ? todayDateInput() : '', status: submissionMode.value ? 'Pending' : 'Draft', slug: '',
    image: '', imgbbDeleteUrl: '', imageMeta: {}, seoDescription: '', content: '',
    featured: false, slider: false, special: false,
    writerName: '', writerDesignation: '', writerEmail: '', writerFacebook: '',
    designation: '', address: '', phone: '',
  });
  tags.value = [];
  inlineMedia.value = [];
  slugTouched.value = false;
  lastUploadedThumbnail.value = '';
  editorError.value = '';
  thumbnailTab.value = 'file';
}

function fillForm(value: StudioArticle): void {
  article.value = value;
  categoryError.value = '';
  form.title = value.title;
  form.subtitle = value.subtitle;
  form.categoryId = value.categoryId || '';
  form.authorId = value.authorId || '';
  form.publishedDate = value.publishedDate || todayDateInput();
  form.status = value.status;
  form.slug = value.slug;
  form.image = value.image;
  form.imgbbDeleteUrl = value.imgbbDeleteUrl || '';
  form.imageMeta = { ...(value.imageMeta || {}) };
  form.seoDescription = value.seoDescription;
  form.content = value.content;
  form.featured = value.featured;
  form.slider = value.slider;
  form.special = value.special;
  tags.value = [...value.tags];
  inlineMedia.value = value.inlineMedia.map((item) => ({ ...item }));
  slugTouched.value = Boolean(value.slug);
  lastUploadedThumbnail.value = value.image;
}

function fillSubmission(value: StudioUserArticle): void {
  submission.value = value;
  fillForm(value);
  form.writerName = value.writerName;
  form.writerDesignation = value.writerDesignation;
  form.writerEmail = value.writerEmail;
  form.writerFacebook = value.writerFacebook;
  form.designation = value.designation;
  form.address = value.address;
  form.phone = value.phone;
}

async function load(): Promise<void> {
  loading.value = true;
  error.value = '';
  notice.value = '';
  authRequired.value = false;
  resetForm();
  if (!hasStudioSession()) {
    authRequired.value = true;
    loading.value = false;
    return;
  }
  try {
    if (submissionMode.value) {
      const [value, referenceOptions] = await Promise.all([
        studioApi.getUserArticle(articleId.value),
        studioApi.options(),
      ]);
      options.value = referenceOptions;
      tagSuggestions.value = [];
      fillSubmission(value);
    } else {
      const [value, referenceOptions, tagList] = await Promise.all([
        isNew.value ? Promise.resolve(null) : studioApi.get(articleId.value),
        studioApi.options(),
        studioApi.tags(),
      ]);
      options.value = referenceOptions;
      tagSuggestions.value = tagList.items;
      if (value) fillForm(value);
    }
  } catch (cause) {
    if (cause instanceof ApiError && cause.status === 401) authRequired.value = true;
    else error.value = messageOf(cause);
  } finally {
    loading.value = false;
  }
}

function slugify(value: string): string {
  const clean = value.normalize('NFC').replace(/\.kehem$/i, '').toLowerCase().trim()
    .replace(/[\s_]+/g, '-').replace(/[^\p{L}\p{N}\p{M}-]/gu, '')
    .replace(/-+/g, '-').replace(/^-+|-+$/g, '');
  return Array.from(clean).slice(0, 180).join('').replace(/-+$/g, '') || `article-${Date.now().toString(36)}`;
}

function autoSlug(): void {
  if (isNew.value && !slugTouched.value) form.slug = slugify(form.title);
}
function markSlugTouched(): void { slugTouched.value = true; }
function generateSlug(): void {
  form.slug = slugify(form.title);
  slugTouched.value = true;
}

function activeInlineMedia(): StudioInlineMedia[] {
  if (typeof DOMParser === 'undefined') return inlineMedia.value;
  const documentFragment = new DOMParser().parseFromString(form.content, 'text/html');
  const urls = new Set(Array.from(documentFragment.querySelectorAll('img[src]'))
    .map((image) => image.getAttribute('src') || ''));
  return inlineMedia.value.filter((item) => urls.has(item.url) || urls.has(item.display_url || ''));
}

function updatePayload(): StudioArticleUpdate {
  const content = sanitizeHtml(form.content);
  form.content = content;
  const retainsCurrentCategory = article.value?.categoryId === form.categoryId;
  const category = selectedCategory?.title ?? (retainsCurrentCategory ? article.value?.category ?? '' : '');
  const categorySlug = selectedCategory?.slug ?? (retainsCurrentCategory ? article.value?.categorySlug ?? '' : '');
  return {
    title: form.title.trim(),
    subtitle: form.subtitle,
    image: form.image || '',
    imgbbDeleteUrl: form.imgbbDeleteUrl || '',
    imageMeta: form.imageMeta || {},
    inlineMedia: activeInlineMedia(),
    content,
    categoryId: form.categoryId || null,
    category,
    categorySlug,
    authorId: form.authorId || null,
    publishedDate: form.publishedDate || null,
    status: form.status,
    slug: isNew.value && !slugTouched.value ? '' : form.slug.trim(),
    tags: [...tags.value],
    seoDescription: form.seoDescription,
    featured: form.featured,
    slider: form.slider,
    special: form.special,
  };
}

function submissionUpdatePayload(): StudioUserArticleUpdate {
  const content = sanitizeHtml(form.content);
  form.content = content;
  return {
    title: form.title.trim(),
    contentTitle: form.subtitle,
    thumbnail: form.image || '',
    imgbbDeleteUrl: form.imgbbDeleteUrl || '',
    thumbnailMeta: form.imageMeta || {},
    inlineMedia: activeInlineMedia(),
    content,
    categoryId: form.categoryId || null,
    writerName: form.writerName.trim(),
    writerDesignation: form.writerDesignation,
    writerEmail: form.writerEmail,
    writerFacebook: form.writerFacebook,
    designation: form.designation,
    address: form.address,
    phone: form.phone,
    tags: [...tags.value],
    slug: form.slug.trim(),
    seoDescription: form.seoDescription,
    status: form.status,
    featured: form.featured,
    slider: form.slider,
    special: form.special,
  };
}

async function save(): Promise<void> {
  error.value = '';
  notice.value = '';
  if (!form.title.trim()) {
    error.value = 'Enter an article title before saving.';
    return;
  }
  if (submissionMode.value && !form.writerName.trim()) {
    error.value = 'Enter the writer name before saving.';
    return;
  }
  if (submissionMode.value && !form.content.trim()) {
    error.value = 'Enter the article content before saving.';
    return;
  }
  if (uploader.uploading.value) {
    error.value = 'Wait for the image upload to finish before saving.';
    return;
  }
  if (saving.value) return;
  saving.value = true;
  try {
    if (submissionMode.value) {
      if (!articleId.value) return;
      fillSubmission(await studioApi.updateUserArticle(articleId.value, submissionUpdatePayload()));
      notice.value = 'User article changes saved successfully.';
    } else {
      const payload = updatePayload();
      if (isNew.value) {
        const created = await studioApi.create(payload);
        article.value = created;
        notice.value = 'Article created successfully.';
        await router.replace({ name: 'studio-article-edit', params: { id: created.id } });
      } else if (articleId.value) {
        fillForm(await studioApi.update(articleId.value, payload));
        notice.value = 'Changes saved successfully.';
      }
    }
  } catch (cause) {
    if (cause instanceof ApiError && cause.status === 401) authRequired.value = true;
    else error.value = messageOf(cause);
  } finally {
    saving.value = false;
  }
}

async function thumbnailChanged(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  error.value = '';
  notice.value = '';
  if (uploader.uploading.value) return;
  uploadContext.value = 'thumbnail';
  try {
    const result = await uploader.upload(file);
    form.image = result.url;
    form.imgbbDeleteUrl = result.delete_url;
    form.imageMeta = { ...result.image_meta };
    lastUploadedThumbnail.value = result.url;
    notice.value = 'Thumbnail uploaded. Save the article to keep its image metadata.';
  } catch (cause) {
    if (cause instanceof ApiError && cause.status === 401) authRequired.value = true;
    else error.value = messageOf(cause);
  } finally {
    input.value = '';
    if (uploadContext.value === 'thumbnail') uploadContext.value = null;
  }
}

function thumbnailUrlInput(): void {
  if (form.image !== lastUploadedThumbnail.value) {
    form.imgbbDeleteUrl = '';
    form.imageMeta = {};
  }
}

function removeThumbnail(): void {
  form.image = '';
  form.imgbbDeleteUrl = '';
  form.imageMeta = {};
  lastUploadedThumbnail.value = '';
}

async function uploadInlineImage(file: File): Promise<string> {
  if (uploader.uploading.value) throw new Error('Wait for the current image upload to finish.');
  uploadContext.value = 'inline';
  uploader.clearError();
  try {
    const result = await uploader.upload(file);
    const media: StudioInlineMedia = {
      url: result.url,
      display_url: result.display_url,
      delete_url: result.delete_url,
      filename: result.filename,
      size: result.size,
      mime: result.mime,
      provider: result.provider,
      uploaded_at: result.uploaded_at,
    };
    if (!inlineMedia.value.some((item) => item.url === media.url)) {
      inlineMedia.value = [...inlineMedia.value, media];
    }
    notice.value = 'Image uploaded. Save the article to keep its inline media metadata.';
    return result.url;
  } catch (cause) {
    if (cause instanceof ApiError && cause.status === 401) authRequired.value = true;
    else error.value = messageOf(cause);
    throw cause;
  } finally {
    if (uploadContext.value === 'inline') uploadContext.value = null;
  }
}

function publicUrl(): string {
  const value = article.value;
  if (submissionMode.value || isNew.value || !value?.path || value.status.trim().toLowerCase() !== 'publish') return '';
  return absoluteUrl(value.path);
}

watch(() => route.fullPath, () => { if (typeof window !== 'undefined') void load(); });
onMounted(load);
</script>

<template>
  <StudioShell active="articles" :title="submissionMode ? 'Edit user article' : isNew ? 'New article' : 'Edit article'">
    <section aria-labelledby="edit-heading">
      <div class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p class="text-xs font-bold uppercase tracking-[0.16em] text-brand">{{ submissionMode ? 'Reader contributions' : 'Content library' }}</p>
          <h2 id="edit-heading" class="mt-1 text-2xl font-extrabold text-ink sm:text-3xl">{{ submissionMode ? 'Edit user article' : isNew ? 'New article' : 'Edit article' }}</h2>
          <p class="mt-2 max-w-2xl text-sm text-muted sm:text-base">{{ submissionMode ? 'Update the reader submission and its moderation details.' : isNew ? 'Write a draft or publish directly to the article library.' : 'Update the article details and publishing settings.' }}</p>
        </div>
        <router-link :to="submissionMode ? '/studio/articles?view=user' : '/studio/articles'" class="inline-flex min-h-10 items-center justify-center gap-2 self-start rounded-xl border border-line bg-surface px-4 text-sm font-bold text-ink transition hover:border-brand hover:text-brand sm:self-auto"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> {{ submissionMode ? 'Back to user articles' : 'Back to articles' }}</router-link>
      </div>

      <div v-if="notice" class="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800" role="status">{{ notice }}</div>
      <div v-if="error" class="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700" role="alert">{{ error }}</div>

      <div v-if="authRequired" class="mt-6 rounded-2xl border border-line bg-surface p-8 text-center shadow-card">
        <span class="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-soft text-2xl text-brand"><i class="fa-solid fa-lock" aria-hidden="true"></i></span>
        <h3 class="mt-4 text-xl font-extrabold text-ink">Editorial sign-in required</h3>
        <p class="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">Your Studio session is missing or has expired. Use the standalone editorial login to continue.</p>
        <a href="/dashboard/" class="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-bold text-accentink transition hover:opacity-90"><i class="fa-solid fa-right-to-bracket" aria-hidden="true"></i> Open editorial login</a>
      </div>

      <div v-else-if="loading" class="mt-6 grid min-h-64 place-items-center rounded-2xl border border-line bg-surface text-muted shadow-card" role="status"><span><i class="fa-solid fa-spinner fa-spin mr-2 text-brand" aria-hidden="true"></i>{{ submissionMode ? 'Loading user article…' : 'Loading article…' }}</span></div>

      <form v-else-if="isNew || article" class="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]" @submit.prevent="save">
        <div class="grid gap-5">
          <section class="rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
            <h3 class="text-lg font-bold text-ink">{{ submissionMode ? 'User article content' : 'Article content' }}</h3>
            <div class="mt-5 grid gap-5">
              <label class="grid gap-2 text-sm font-semibold text-ink2">Title <span class="text-red-600" aria-hidden="true">*</span><input v-model="form.title" type="text" required maxlength="300" class="w-full rounded-xl border border-line bg-background px-4 py-3 font-normal text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand" @input="autoSlug" /></label>
              <label class="grid gap-2 text-sm font-semibold text-ink2">Subtitle<textarea v-model="form.subtitle" rows="2" class="w-full rounded-xl border border-line bg-background px-4 py-3 font-normal text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand"></textarea></label>
              <div class="grid gap-2 text-sm font-semibold text-ink2">
                <span>Content</span>
                <VisualWeaverEditor v-model="form.content" :on-image-upload="uploadInlineImage" @load-error="editorError = $event" />
                <p v-if="editorError" class="text-xs font-normal text-red-600" role="alert">{{ editorError }}</p>
                <p v-if="uploadContext === 'inline' && imageUploading" class="text-xs font-normal text-brand" role="status"><i class="fa-solid fa-spinner fa-spin mr-1" aria-hidden="true"></i>Compressing and uploading image…</p>
              </div>
            </div>
          </section>

          <section class="rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
            <h3 class="text-lg font-bold text-ink">Thumbnail & search</h3>
            <div class="mt-5 grid gap-5">
              <div class="grid gap-3 sm:grid-cols-[160px_minmax(0,1fr)] sm:items-start">
                <div class="grid h-28 w-full place-items-center overflow-hidden rounded-xl border border-line bg-soft text-muted sm:w-40">
                  <img v-if="form.image" :src="form.image" alt="Thumbnail preview" referrerpolicy="no-referrer" class="h-full w-full object-cover" />
                  <i v-else class="fa-regular fa-image text-3xl" aria-hidden="true"></i>
                </div>
                <div class="grid gap-3">
                  <div class="flex rounded-xl border border-line bg-soft p-1" role="tablist" aria-label="Thumbnail source">
                    <button
                      v-for="tab in thumbnailTabs"
                      :id="`thumbnail-tab-${tab.id}`"
                      :key="tab.id"
                      type="button"
                      role="tab"
                      :aria-selected="thumbnailTab === tab.id"
                      :aria-controls="`thumbnail-panel-${tab.id}`"
                      :tabindex="thumbnailTab === tab.id ? 0 : -1"
                      :disabled="imageUploading"
                      class="min-h-9 flex-1 rounded-lg px-2 text-xs font-bold transition focus:outline-none focus:ring-2 focus:ring-brand disabled:cursor-not-allowed disabled:opacity-60"
                      :class="thumbnailTab === tab.id ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'"
                      @click="selectThumbnailTab(tab.id)"
                      @keydown.left.prevent="selectThumbnailTab(tab.id === 'file' ? 'url' : 'file', true)"
                      @keydown.right.prevent="selectThumbnailTab(tab.id === 'file' ? 'url' : 'file', true)"
                    >{{ tab.label }}</button>
                  </div>

                  <div v-if="thumbnailTab === 'file'" id="thumbnail-panel-file" role="tabpanel" aria-labelledby="thumbnail-tab-file" class="grid gap-2">
                    <label class="grid gap-2 text-sm font-semibold text-ink2">File Upload<input type="file" accept="image/jpeg,image/png,image/webp" class="w-full rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink file:mr-3 file:rounded-lg file:border-0 file:bg-soft file:px-3 file:py-2 file:font-bold file:text-ink2" :disabled="imageUploading" @change="thumbnailChanged" /></label>
                    <p class="text-xs font-normal text-muted">JPG, PNG, or WebP. The image is resized and compressed before upload.</p>
                    <p v-if="uploadContext === 'thumbnail' && imageUploading" class="text-xs font-normal text-brand" role="status"><i class="fa-solid fa-spinner fa-spin mr-1" aria-hidden="true"></i>Compressing and uploading image…</p>
                  </div>
                  <div v-else id="thumbnail-panel-url" role="tabpanel" aria-labelledby="thumbnail-tab-url" class="grid gap-2">
                    <label class="grid gap-2 text-sm font-semibold text-ink2">Image URL<input v-model="form.image" type="url" class="w-full rounded-xl border border-line bg-background px-3 py-3 font-normal text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand" placeholder="https://…" :disabled="imageUploading" @input="thumbnailUrlInput" /></label>
                    <p class="text-xs font-normal text-muted">Paste a public JPG, PNG, or WebP URL to use it as the thumbnail.</p>
                  </div>
                  <div class="flex flex-wrap gap-2">
                    <button v-if="form.image" type="button" class="min-h-9 rounded-lg border border-red-200 px-3 text-xs font-bold text-red-600 transition hover:bg-red-50" :disabled="imageUploading" @click="removeThumbnail">Remove thumbnail</button>
                  </div>
                </div>
              </div>
              <label class="grid gap-2 text-sm font-semibold text-ink2">SEO description<textarea v-model="form.seoDescription" rows="3" maxlength="500" class="w-full rounded-xl border border-line bg-background px-4 py-3 font-normal text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand"></textarea></label>
            </div>
          </section>
        </div>

        <aside class="grid content-start gap-5">
          <section class="rounded-2xl border border-line bg-surface p-5 shadow-card">
            <h3 class="text-lg font-bold text-ink">{{ submissionMode ? 'Moderation' : 'Publishing' }}</h3>
            <div class="mt-5 grid gap-4">
              <div class="grid gap-2 text-sm font-semibold text-ink2">
                <span>Status</span>
                <ToggleButton v-model="form.status" :options="statusOptions" aria-label="Article status" :disabled="saving || imageUploading" />
              </div>
              <label v-if="!submissionMode" class="grid gap-2 text-sm font-semibold text-ink2">Published date<input v-model="form.publishedDate" type="date" class="w-full rounded-xl border border-line bg-background px-3 py-3 font-normal text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand" /><span class="text-xs font-normal text-muted">Defaults to today. You can change it before publishing.</span></label>
              <p v-else class="text-xs font-normal text-muted">The original submission date is preserved.</p>
              <div class="grid gap-2 text-sm font-semibold text-ink2">
                <label for="article-category">Category</label>
                <Combobox
                  id="article-category"
                  v-model="form.categoryId"
                  :options="categoryOptions"
                  :create-enabled="canManageCategories && !categoryCreating"
                  create-label="Create new"
                  :disabled="saving || categoryCreating"
                  placeholder="Search or create categories…"
                  aria-label="Category"
                  @create="createCategory"
                />
                <span class="text-xs font-normal text-muted">{{ canManageCategories ? 'Choose an existing category, or type a new name and choose Create new.' : 'Choose an existing category.' }}</span>
                <p v-if="categoryCreating" class="text-xs font-normal text-brand" role="status"><i class="fa-solid fa-spinner fa-spin mr-1" aria-hidden="true"></i>Creating category…</p>
                <p v-if="categoryError" class="text-xs font-normal text-red-600" role="alert">{{ categoryError }}</p>
                <CategoryThumbnailEditor
                  v-if="canManageCategories && selectedCategory"
                  :key="selectedCategory.id"
                  :category="selectedCategory"
                  @updated="categoryUpdated"
                />
              </div>
              <div v-if="!submissionMode" class="grid gap-2 text-sm font-semibold text-ink2">
                <label for="article-author">Author</label>
                <Combobox id="article-author" v-model="form.authorId" :options="authorOptions" placeholder="Search authors…" aria-label="Author" />
              </div>
              <div v-else class="grid gap-4 rounded-xl border border-line bg-soft/40 p-4">
                <label class="grid gap-2 text-sm font-semibold text-ink2">Writer name <span class="text-red-600" aria-hidden="true">*</span><input v-model="form.writerName" type="text" required maxlength="200" class="w-full rounded-xl border border-line bg-background px-3 py-3 font-normal text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand" /></label>
                <label class="grid gap-2 text-sm font-semibold text-ink2">Writer designation<input v-model="form.writerDesignation" type="text" maxlength="200" class="w-full rounded-xl border border-line bg-background px-3 py-3 font-normal text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand" /></label>
                <label class="grid gap-2 text-sm font-semibold text-ink2">Writer email<input v-model="form.writerEmail" type="email" maxlength="320" class="w-full rounded-xl border border-line bg-background px-3 py-3 font-normal text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand" /></label>
                <label class="grid gap-2 text-sm font-semibold text-ink2">Facebook URL<input v-model="form.writerFacebook" type="url" class="w-full rounded-xl border border-line bg-background px-3 py-3 font-normal text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand" placeholder="https://…" /></label>
                <details class="text-sm font-semibold text-ink2">
                  <summary class="cursor-pointer">Submitter details</summary>
                  <div class="mt-3 grid gap-3 font-normal">
                    <label class="grid gap-2">Designation<input v-model="form.designation" type="text" class="w-full rounded-xl border border-line bg-background px-3 py-2" /></label>
                    <label class="grid gap-2">Address<textarea v-model="form.address" rows="2" class="w-full rounded-xl border border-line bg-background px-3 py-2"></textarea></label>
                    <label class="grid gap-2">Phone<input v-model="form.phone" type="tel" class="w-full rounded-xl border border-line bg-background px-3 py-2" /></label>
                  </div>
                </details>
              </div>
              <label class="grid gap-2 text-sm font-semibold text-ink2">URL slug<div class="flex gap-2"><input v-model="form.slug" type="text" class="min-w-0 flex-1 rounded-xl border border-line bg-background px-3 py-3 font-normal text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand" placeholder="Generated from title" @input="markSlugTouched" /><button type="button" class="min-h-11 rounded-xl border border-line px-3 text-xs font-bold text-brand transition hover:bg-soft" @click="generateSlug">Generate</button></div><span class="text-xs font-normal text-muted">Leave blank when creating to generate it automatically.</span></label>
              <div class="grid gap-2 text-sm font-semibold text-ink2">
                <label for="article-tags">Tags</label>
                <Combobox id="article-tags" v-model="tags" :options="tagOptions" multiple allow-custom placeholder="Search or add tags…" aria-label="Article tags" />
                <span class="text-xs font-normal text-muted">Choose a published tag or type a new one and press Enter.</span>
              </div>
            </div>
          </section>

          <section class="rounded-2xl border border-line bg-surface p-5 shadow-card">
            <h3 class="text-lg font-bold text-ink">Homepage placement</h3>
            <div class="mt-4 grid gap-3 text-sm font-semibold text-ink2">
              <label class="flex items-center gap-3"><input v-model="form.featured" type="checkbox" class="h-4 w-4 accent-[var(--brand)]" /> Featured article</label>
              <label class="flex items-center gap-3"><input v-model="form.slider" type="checkbox" class="h-4 w-4 accent-[var(--brand)]" /> Hero slider</label>
              <label class="flex items-center gap-3"><input v-model="form.special" type="checkbox" class="h-4 w-4 accent-[var(--brand)]" /> Special article</label>
            </div>
          </section>

          <a v-if="publicUrl()" :href="publicUrl()" target="_blank" rel="noopener noreferrer" class="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-bold text-ink transition hover:border-brand hover:text-brand">View public article<i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i></a>

          <div class="flex flex-col gap-2 sm:flex-row lg:flex-col">
            <button type="submit" class="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-bold text-accentink transition hover:opacity-90 disabled:opacity-60" :disabled="saving || imageUploading || categoryCreating"><i :class="['fa-solid', saving ? 'fa-spinner fa-spin' : 'fa-floppy-disk']" aria-hidden="true"></i>{{ saving ? 'Saving…' : isNew ? 'Create article' : 'Save changes' }}</button>
            <router-link :to="submissionMode ? '/studio/articles?view=user' : '/studio/articles'" class="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-line bg-surface px-4 text-sm font-bold text-ink transition hover:bg-soft">Cancel</router-link>
          </div>
        </aside>
      </form>

      <div v-else class="mt-6 rounded-2xl border border-line bg-surface p-8 text-center shadow-card"><p class="text-sm text-muted">The requested article could not be loaded.</p><router-link to="/studio/articles" class="mt-4 inline-flex font-bold text-brand hover:underline">Return to articles</router-link></div>
    </section>
  </StudioShell>
</template>
