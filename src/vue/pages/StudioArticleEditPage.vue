<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import StudioShell from '../components/dashboard/StudioShell.vue';
import { useMeta } from '../composables/useMeta';
import { hasStudioSession, studioApi } from '../studio-api';
import { ApiError } from '../api';
import { absoluteUrl } from '../../meta';
import type { StudioArticle, StudioArticleUpdate } from '../types';

const route = useRoute();
const articleId = computed(() => String(route.params.id || ''));
const article = ref<StudioArticle | null>(null);
const loading = ref(true);
const saving = ref(false);
const error = ref('');
const notice = ref('');
const authRequired = ref(false);

const form = reactive({
  title: '',
  subtitle: '',
  author: '',
  category: '',
  publishedDate: '',
  status: 'Draft',
  slug: '',
  image: '',
  tags: '',
  seoDescription: '',
  content: '',
  featured: false,
  slider: false,
  special: false,
});

useMeta(() => ({
  title: article.value ? `Edit ${article.value.title}` : 'Edit article',
  path: `/studio/articles/${articleId.value}/edit`,
  noindex: true,
}));

function messageOf(cause: unknown): string {
  return cause instanceof ApiError ? cause.message : 'The article could not be loaded or saved.';
}

function fillForm(value: StudioArticle): void {
  article.value = value;
  form.title = value.title;
  form.subtitle = value.subtitle;
  form.author = value.author;
  form.category = value.category;
  form.publishedDate = value.publishedDate;
  form.status = value.status;
  form.slug = value.slug;
  form.image = value.image;
  form.tags = value.tags.join(', ');
  form.seoDescription = value.seoDescription;
  form.content = value.content;
  form.featured = value.featured;
  form.slider = value.slider;
  form.special = value.special;
}

async function load(): Promise<void> {
  loading.value = true;
  error.value = '';
  notice.value = '';
  authRequired.value = false;
  if (!articleId.value || !hasStudioSession()) {
    authRequired.value = true;
    loading.value = false;
    return;
  }
  try {
    fillForm(await studioApi.get(articleId.value));
  } catch (cause) {
    if (cause instanceof ApiError && cause.status === 401) authRequired.value = true;
    else error.value = messageOf(cause);
  } finally {
    loading.value = false;
  }
}

function updatePayload(): StudioArticleUpdate {
  return {
    title: form.title.trim(),
    subtitle: form.subtitle,
    author: form.author,
    category: form.category,
    publishedDate: form.publishedDate || null,
    status: form.status,
    slug: form.slug.trim(),
    image: form.image || null,
    tags: form.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
    seoDescription: form.seoDescription,
    content: form.content,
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
  if (!articleId.value || saving.value) return;
  saving.value = true;
  try {
    fillForm(await studioApi.update(articleId.value, updatePayload()));
    notice.value = 'Changes saved successfully.';
  } catch (cause) {
    if (cause instanceof ApiError && cause.status === 401) authRequired.value = true;
    else error.value = messageOf(cause);
  } finally {
    saving.value = false;
  }
}

function publicUrl(): string {
  const value = article.value;
  // Match the reader API's published-only contract exactly.
  if (!value?.path || value.status.trim().toLowerCase() !== 'publish') return '';
  return absoluteUrl(value.path);
}

watch(articleId, () => { if (typeof window !== 'undefined') void load(); });
onMounted(load);
</script>

<template>
  <StudioShell active="articles" title="Edit article">
    <section aria-labelledby="edit-heading">
      <div class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p class="text-xs font-bold uppercase tracking-[0.16em] text-brand">Content library</p>
          <h2 id="edit-heading" class="mt-1 text-2xl font-extrabold text-ink sm:text-3xl">Edit article</h2>
          <p class="mt-2 max-w-2xl text-sm text-muted sm:text-base">Update the article details and publishing settings.</p>
        </div>
        <router-link to="/studio/articles" class="inline-flex min-h-10 items-center justify-center gap-2 self-start rounded-xl border border-line bg-surface px-4 text-sm font-bold text-ink transition hover:border-brand hover:text-brand sm:self-auto"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Back to articles</router-link>
      </div>

      <div v-if="notice" class="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800" role="status">{{ notice }}</div>
      <div v-if="error" class="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700" role="alert">{{ error }}</div>

      <div v-if="authRequired" class="mt-6 rounded-2xl border border-line bg-surface p-8 text-center shadow-card">
        <span class="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-soft text-2xl text-brand"><i class="fa-solid fa-lock" aria-hidden="true"></i></span>
        <h3 class="mt-4 text-xl font-extrabold text-ink">Editorial sign-in required</h3>
        <p class="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">Your Studio session is missing or has expired. Use the standalone editorial login to continue.</p>
        <a href="/dashboard/" class="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-bold text-accentink transition hover:opacity-90"><i class="fa-solid fa-right-to-bracket" aria-hidden="true"></i> Open editorial login</a>
      </div>

      <div v-else-if="loading" class="mt-6 grid min-h-64 place-items-center rounded-2xl border border-line bg-surface text-muted shadow-card" role="status"><span><i class="fa-solid fa-spinner fa-spin mr-2 text-brand" aria-hidden="true"></i>Loading article…</span></div>

      <form v-else-if="article" class="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]" @submit.prevent="save">
        <div class="grid gap-5">
          <section class="rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
            <h3 class="text-lg font-bold text-ink">Article content</h3>
            <div class="mt-5 grid gap-5">
              <label class="grid gap-2 text-sm font-semibold text-ink2">Title <span class="text-red-600" aria-hidden="true">*</span><input v-model="form.title" type="text" required maxlength="300" class="w-full rounded-xl border border-line bg-background px-4 py-3 font-normal text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand" /></label>
              <label class="grid gap-2 text-sm font-semibold text-ink2">Subtitle<textarea v-model="form.subtitle" rows="2" class="w-full rounded-xl border border-line bg-background px-4 py-3 font-normal text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand"></textarea></label>
              <label class="grid gap-2 text-sm font-semibold text-ink2">Content<textarea v-model="form.content" rows="16" class="w-full rounded-xl border border-line bg-background px-4 py-3 font-mono text-sm font-normal leading-6 text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand"></textarea><span class="text-xs font-normal text-muted">HTML is sanitized when the public article is rendered.</span></label>
            </div>
          </section>

          <section class="rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
            <h3 class="text-lg font-bold text-ink">Search & social</h3>
            <div class="mt-5 grid gap-5">
              <label class="grid gap-2 text-sm font-semibold text-ink2">SEO description<textarea v-model="form.seoDescription" rows="3" maxlength="500" class="w-full rounded-xl border border-line bg-background px-4 py-3 font-normal text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand"></textarea></label>
              <label class="grid gap-2 text-sm font-semibold text-ink2">Thumbnail URL<input v-model="form.image" type="url" class="w-full rounded-xl border border-line bg-background px-4 py-3 font-normal text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand" placeholder="https://…" /></label>
            </div>
          </section>
        </div>

        <aside class="grid content-start gap-5">
          <section class="rounded-2xl border border-line bg-surface p-5 shadow-card">
            <h3 class="text-lg font-bold text-ink">Publishing</h3>
            <div class="mt-5 grid gap-4">
              <label class="grid gap-2 text-sm font-semibold text-ink2">Status<select v-model="form.status" class="w-full rounded-xl border border-line bg-background px-3 py-3 font-normal text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand"><option value="Draft">Draft</option><option value="Publish">Publish</option><option v-if="form.status !== 'Draft' && form.status !== 'Publish'" :value="form.status">{{ form.status }}</option></select></label>
              <label class="grid gap-2 text-sm font-semibold text-ink2">Published date<input v-model="form.publishedDate" type="date" class="w-full rounded-xl border border-line bg-background px-3 py-3 font-normal text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand" /></label>
              <label class="grid gap-2 text-sm font-semibold text-ink2">Author<input v-model="form.author" type="text" class="w-full rounded-xl border border-line bg-background px-3 py-3 font-normal text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand" /></label>
              <label class="grid gap-2 text-sm font-semibold text-ink2">Category<input v-model="form.category" type="text" class="w-full rounded-xl border border-line bg-background px-3 py-3 font-normal text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand" /></label>
              <label class="grid gap-2 text-sm font-semibold text-ink2">URL slug<input v-model="form.slug" type="text" class="w-full rounded-xl border border-line bg-background px-3 py-3 font-normal text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand" /></label>
              <label class="grid gap-2 text-sm font-semibold text-ink2">Tags<input v-model="form.tags" type="text" class="w-full rounded-xl border border-line bg-background px-3 py-3 font-normal text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand" placeholder="tag one, tag two" /><span class="text-xs font-normal text-muted">Separate tags with commas.</span></label>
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
            <button type="submit" class="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-bold text-accentink transition hover:opacity-90 disabled:opacity-60" :disabled="saving"><i :class="['fa-solid', saving ? 'fa-spinner fa-spin' : 'fa-floppy-disk']" aria-hidden="true"></i>{{ saving ? 'Saving…' : 'Save changes' }}</button>
            <router-link to="/studio/articles" class="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-line bg-surface px-4 text-sm font-bold text-ink transition hover:bg-soft">Cancel</router-link>
          </div>
        </aside>
      </form>

      <div v-else class="mt-6 rounded-2xl border border-line bg-surface p-8 text-center shadow-card"><p class="text-sm text-muted">The requested article could not be loaded.</p><router-link to="/studio/articles" class="mt-4 inline-flex font-bold text-brand hover:underline">Return to articles</router-link></div>
    </section>
  </StudioShell>
</template>
