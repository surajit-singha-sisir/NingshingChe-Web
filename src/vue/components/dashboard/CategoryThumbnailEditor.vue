<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { ApiError } from '../../api';
import { useImgbbUploader } from '../../composables/useImgbbUploader';
import { studioApi } from '../../studio-api';
import type { StudioCategoryOption } from '../../types';

const props = defineProps<{ category: StudioCategoryOption }>();
const emit = defineEmits<{ updated: [category: StudioCategoryOption] }>();

const thumbnail = ref(props.category.thumbnail || '');
const dirty = ref(false);
const saving = ref(false);
const error = ref('');
const notice = ref('');
const uploader = useImgbbUploader();
const uploading = computed(() => uploader.uploading.value);

function messageOf(cause: unknown): string {
  if (cause instanceof ApiError) return cause.message;
  if (cause instanceof Error) return cause.message;
  return 'The category thumbnail could not be saved.';
}

function syncThumbnail(): void {
  thumbnail.value = props.category.thumbnail || '';
  dirty.value = false;
  error.value = '';
  notice.value = '';
}

watch(() => props.category.id, syncThumbnail, { immediate: true });
watch(() => props.category.thumbnail, (value) => {
  if (!dirty.value) thumbnail.value = value || '';
});

function markDirty(): void {
  dirty.value = true;
  notice.value = '';
}

async function thumbnailChanged(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file || uploading.value) return;
  error.value = '';
  notice.value = '';
  try {
    const result = await uploader.upload(file);
    thumbnail.value = result.url;
    dirty.value = true;
    notice.value = 'Image uploaded. Save the category thumbnail to keep it.';
  } catch (cause) {
    error.value = messageOf(cause);
  } finally {
    input.value = '';
  }
}

async function saveThumbnail(): Promise<void> {
  if (saving.value || uploading.value) return;
  saving.value = true;
  error.value = '';
  notice.value = '';
  try {
    const updated = await studioApi.updateCategory(props.category.id, { thumbnail: thumbnail.value.trim() });
    thumbnail.value = updated.thumbnail;
    dirty.value = false;
    emit('updated', updated);
    notice.value = 'Category thumbnail saved.';
  } catch (cause) {
    error.value = messageOf(cause);
  } finally {
    saving.value = false;
  }
}

function clearThumbnail(): void {
  thumbnail.value = '';
  dirty.value = true;
  notice.value = 'Click Save thumbnail to remove the current image.';
}
</script>

<template>
  <div class="mt-4 rounded-xl border border-line bg-background/60 p-3">
    <div class="flex items-start justify-between gap-3">
      <div>
        <h4 class="text-sm font-bold text-ink">Category thumbnail</h4>
        <p class="mt-1 text-xs font-normal text-muted">Used on the home page and category page, not from an article cover.</p>
      </div>
      <span class="max-w-32 truncate text-xs font-semibold text-brand">{{ category.title }}</span>
    </div>

    <div class="mt-3 grid gap-3 sm:grid-cols-[96px_minmax(0,1fr)]">
      <div class="grid h-20 w-full place-items-center overflow-hidden rounded-lg border border-line bg-soft text-muted">
        <img v-if="thumbnail" :src="thumbnail" alt="Category thumbnail preview" referrerpolicy="no-referrer" class="h-full w-full object-cover" />
        <i v-else class="fa-regular fa-image text-2xl" aria-hidden="true"></i>
      </div>
      <div class="grid gap-2">
        <label class="grid gap-1 text-xs font-semibold text-ink2">Image URL
          <input v-model="thumbnail" type="url" placeholder="https://…" class="w-full rounded-lg border border-line bg-surface px-3 py-2 font-normal text-ink outline-none focus:border-brand" :disabled="uploading || saving" @input="markDirty" />
        </label>
        <label class="grid gap-1 text-xs font-semibold text-ink2">Upload image
          <input type="file" accept="image/jpeg,image/png,image/webp" class="w-full rounded-lg border border-line bg-surface px-2 py-1.5 font-normal text-ink file:mr-2 file:rounded-md file:border-0 file:bg-soft file:px-2 file:py-1 file:text-xs file:font-bold" :disabled="uploading || saving" @change="thumbnailChanged" />
        </label>
        <p class="text-xs font-normal text-muted">JPG, PNG, or WebP. Save the category after uploading or pasting a URL.</p>
        <p v-if="uploading" class="text-xs font-normal text-brand" role="status"><i class="fa-solid fa-spinner fa-spin mr-1" aria-hidden="true"></i>Uploading category image…</p>
        <div class="flex flex-wrap gap-2">
          <button type="button" class="min-h-9 rounded-lg bg-brand px-3 text-xs font-bold text-accentink transition hover:opacity-90 disabled:opacity-60" :disabled="uploading || saving" @click="saveThumbnail"><i :class="['fa-solid', saving ? 'fa-spinner fa-spin' : 'fa-floppy-disk']" aria-hidden="true"></i>{{ saving ? 'Saving…' : 'Save thumbnail' }}</button>
          <button v-if="thumbnail" type="button" class="min-h-9 rounded-lg border border-red-200 px-3 text-xs font-bold text-red-600 transition hover:bg-red-50 disabled:opacity-60" :disabled="uploading || saving" @click="clearThumbnail">Clear</button>
        </div>
        <p v-if="notice" class="text-xs font-normal text-emerald-700" role="status">{{ notice }}</p>
        <p v-if="error" class="text-xs font-normal text-red-600" role="alert">{{ error }}</p>
      </div>
    </div>
  </div>
</template>
