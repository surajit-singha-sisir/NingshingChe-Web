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
  audioFileError,
  discardStudioAudio,
  uploadStudioAudio,
  type StudioAudioUploadResult,
} from '../studio-music';
import type { DataTableColumn } from '../dashboard';
import type {
  StudioImageMeta,
  StudioMusicInput,
  StudioMusicStatus,
  StudioMusicTrack,
} from '../types';

useMeta(() => ({ title: 'Music', path: '/studio/music', noindex: true }));

interface MusicFormState {
  title: string;
  bnTitle: string;
  artist: string;
  bnArtist: string;
  album: string;
  bnAlbum: string;
  genre: string;
  description: string;
  lyrics: string;
  videoLink: string;
  thumbnailUrl: string;
  artistImage: string;
  artistDescription: string;
  albumImage: string;
  albumDescription: string;
  audioUrl: string;
  fileStoragePath: string;
  fileSizeMb: number;
  durationSeconds: number;
  sortOrder: number;
  status: StudioMusicStatus;
}

const tracks = ref<StudioMusicTrack[]>([]);
const loading = ref(true);
const error = ref('');
const authRequired = ref(false);
const query = ref('');
const statusFilter = ref<'all' | StudioMusicStatus>('all');
const sortKey = ref('title');
const sortDirection = ref<'asc' | 'desc'>('asc');
const { notify } = useToast();
let loadSequence = 0;

const columns: DataTableColumn[] = [
  { key: 'thumbnailUrl', label: 'Cover' },
  { key: 'title', label: 'Track', sortable: true },
  { key: 'artist', label: 'Artist', sortable: true },
  { key: 'album', label: 'Album' },
  { key: 'genre', label: 'Genre' },
  { key: 'durationSeconds', label: 'Duration', sortable: true },
  { key: 'status', label: 'Status', sortable: true },
  { key: 'actions', label: 'Action', class: 'text-right' },
];

const filteredTracks = computed(() => {
  const term = query.value.trim().toLocaleLowerCase();
  const direction = sortDirection.value === 'asc' ? 1 : -1;
  return tracks.value
    .filter((track) => statusFilter.value === 'all' || track.status === statusFilter.value)
    .filter((track) => {
      if (!term) return true;
      return [track.title, track.bnTitle, track.artist, track.bnArtist, track.album, track.bnAlbum, track.genre, track.description]
        .some((value) => value.toLocaleLowerCase().includes(term));
    })
    .sort((left, right) => {
      const a = left[sortKey.value as keyof StudioMusicTrack] ?? '';
      const b = right[sortKey.value as keyof StudioMusicTrack] ?? '';
      if (typeof a === 'number' && typeof b === 'number') return (a - b) * direction;
      return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' }) * direction;
    });
});

function sortBy(key: string): void {
  if (!['title', 'artist', 'durationSeconds', 'status'].includes(key)) return;
  if (sortKey.value === key) sortDirection.value = sortDirection.value === 'asc' ? 'desc' : 'asc';
  else {
    sortKey.value = key;
    sortDirection.value = 'asc';
  }
}

function messageOf(cause: unknown): string {
  if (cause instanceof ApiError || cause instanceof Error) return cause.message;
  return 'The music request could not be completed.';
}

function formatDuration(value: number): string {
  const total = Math.max(0, Math.trunc(Number(value) || 0));
  if (!total) return '—';
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function formatDate(value: string): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' }).format(date);
}

function statusClass(status: StudioMusicStatus): string {
  if (status === 'Published') return 'bg-emerald-100 text-emerald-700';
  if (status === 'Rejected') return 'bg-red-100 text-red-700';
  return 'bg-amber-100 text-amber-800';
}

async function load(): Promise<void> {
  const request = ++loadSequence;
  loading.value = true;
  error.value = '';
  authRequired.value = false;
  if (!hasStudioSession()) {
    authRequired.value = true;
    loading.value = false;
    return;
  }
  try {
    const result = await studioApi.music();
    if (request === loadSequence) tracks.value = result.items;
  } catch (cause) {
    if (request !== loadSequence) return;
    tracks.value = [];
    if (cause instanceof ApiError && cause.status === 401) authRequired.value = true;
    else error.value = messageOf(cause);
  } finally {
    if (request === loadSequence) loading.value = false;
  }
}

const editorOpen = ref(false);
const editingTrackId = ref('');
const currentTrack = ref<StudioMusicTrack | null>(null);
const saving = ref(false);
const editorError = ref('');
const form = reactive<MusicFormState>({
  title: '', bnTitle: '', artist: '', bnArtist: '', album: '', bnAlbum: '', genre: '',
  description: '', lyrics: '', videoLink: '', thumbnailUrl: '', artistImage: '',
  artistDescription: '', albumImage: '', albumDescription: '', audioUrl: '',
  fileStoragePath: '', fileSizeMb: 0, durationSeconds: 0, sortOrder: 0, status: 'Published',
});
const sourceTab = ref<'upload' | 'url'>('upload');
const sourceTabs = [
  { id: 'upload' as const, label: 'Upload audio' },
  { id: 'url' as const, label: 'External URL' },
];
const pendingAudio = ref<File | null>(null);
const audioNotice = ref('');
const audioError = ref('');
const keepingStoredAudio = computed(() => currentTrack.value?.fileProvider === 'supabase-storage' && Boolean(currentTrack.value.fileStoragePath));
const coverDeleteUrl = ref('');
const coverMeta = ref<StudioImageMeta>({});
const coverTouched = ref(false);
const uploader = useImgbbUploader(studioApi.uploadImage);
const imageUploading = computed(() => uploader.uploading.value);
const imageError = computed(() => uploader.error.value);

function selectSource(id: 'upload' | 'url'): void {
  sourceTab.value = id;
  pendingAudio.value = null;
  audioNotice.value = '';
  audioError.value = '';
  editorError.value = '';
}

function setAudioFromTrack(track?: StudioMusicTrack): void {
  form.audioUrl = track?.audioUrl || '';
  form.fileStoragePath = track?.fileStoragePath || '';
  form.fileSizeMb = track?.fileSizeMb || 0;
  form.durationSeconds = track?.durationSeconds || 0;
  sourceTab.value = track ? (track.fileProvider === 'supabase-storage' ? 'upload' : 'url') : 'upload';
}

function openEditor(track?: StudioMusicTrack): void {
  editingTrackId.value = track?.id || '';
  currentTrack.value = track || null;
  Object.assign(form, {
    title: track?.title || '', bnTitle: track?.bnTitle || '',
    artist: track?.artist || '', bnArtist: track?.bnArtist || '',
    album: track?.album || '', bnAlbum: track?.bnAlbum || '',
    genre: track?.genre || '', description: track?.description || '', lyrics: track?.lyrics || '',
    videoLink: track?.videoLink || '', thumbnailUrl: track?.thumbnailUrl || '',
    artistImage: track?.artistImage || '', artistDescription: track?.artistDescription || '',
    albumImage: track?.albumImage || '', albumDescription: track?.albumDescription || '',
    audioUrl: track?.audioUrl || '', fileStoragePath: track?.fileStoragePath || '',
    fileSizeMb: track?.fileSizeMb || 0, durationSeconds: track?.durationSeconds || 0,
    sortOrder: track?.sortOrder || 0, status: track?.status || 'Published',
  });
  sourceTab.value = track ? (track.fileProvider === 'supabase-storage' ? 'upload' : 'url') : 'upload';
  pendingAudio.value = null;
  audioNotice.value = '';
  audioError.value = '';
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

async function imageFileChanged(event: Event, target: 'cover' | 'artist' | 'album'): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file || imageUploading.value) return;
  uploader.clearError();
  try {
    const result = await uploader.upload(file);
    if (target === 'cover') {
      form.thumbnailUrl = result.url;
      coverTouched.value = true;
      coverDeleteUrl.value = result.delete_url;
      coverMeta.value = result.image_meta;
    } else if (target === 'artist') form.artistImage = result.url;
    else form.albumImage = result.url;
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
  form.thumbnailUrl = '';
  markCoverChanged();
}

function clearArtistImage(): void {
  if (!imageUploading.value && !saving.value) form.artistImage = '';
}

function clearAlbumImage(): void {
  if (!imageUploading.value && !saving.value) form.albumImage = '';
}

function audioChanged(event: Event): void {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  const validationError = audioFileError(file);
  if (validationError) {
    pendingAudio.value = null;
    audioNotice.value = '';
    audioError.value = validationError;
    setAudioFromTrack(currentTrack.value || undefined);
    return;
  }
  pendingAudio.value = file;
  audioError.value = '';
  audioNotice.value = `${file.name} is ready. It will upload when you save this track.`;
  form.fileSizeMb = Math.round((file.size / (1024 * 1024) + Number.EPSILON) * 100) / 100;
}

function clearPendingAudio(): void {
  if (saving.value) return;
  pendingAudio.value = null;
  audioNotice.value = '';
  audioError.value = '';
  setAudioFromTrack(currentTrack.value || undefined);
}

async function saveMusic(): Promise<void> {
  if (saving.value || imageUploading.value) return;
  if (!form.title.trim()) {
    editorError.value = 'Track title is required.';
    return;
  }
  if (sourceTab.value === 'url' && !form.audioUrl.trim()) {
    editorError.value = 'Enter an external audio URL or choose Upload audio.';
    return;
  }
  if (sourceTab.value === 'upload' && !pendingAudio.value && !keepingStoredAudio.value) {
    editorError.value = 'Choose an audio file to upload.';
    return;
  }
  for (const [label, value, integer] of [
    ['File size', form.fileSizeMb, false],
    ['Duration', form.durationSeconds, true],
    ['Sort order', form.sortOrder, true],
  ] as const) {
    if (!Number.isFinite(Number(value)) || Number(value) < 0 || (integer && !Number.isInteger(Number(value)))) {
      editorError.value = `${label} must be a non-negative ${integer ? 'whole number' : 'number'}.`;
      return;
    }
  }

  const editing = Boolean(editingTrackId.value);
  const id = editingTrackId.value;
  const audioSnapshot = {
    audioUrl: form.audioUrl,
    fileStoragePath: form.fileStoragePath,
    fileSizeMb: form.fileSizeMb,
    durationSeconds: form.durationSeconds,
  };
  let uploaded: StudioAudioUploadResult | null = null;
  let recordSaved = false;
  saving.value = true;
  editorError.value = '';
  try {
    if (sourceTab.value === 'upload' && pendingAudio.value) {
      uploaded = await uploadStudioAudio(pendingAudio.value);
      form.audioUrl = uploaded.publicUrl;
      form.fileStoragePath = uploaded.path;
      form.fileSizeMb = uploaded.fileSizeMb;
    }

    const storedPath = sourceTab.value === 'upload'
      ? uploaded?.path || (currentTrack.value?.fileProvider === 'supabase-storage' ? currentTrack.value.fileStoragePath : '')
      : '';
    const payload: StudioMusicInput = {
      title: form.title.trim(),
      bnTitle: form.bnTitle.trim(),
      artist: form.artist.trim(),
      bnArtist: form.bnArtist.trim(),
      album: form.album.trim(),
      bnAlbum: form.bnAlbum.trim(),
      genre: form.genre.trim(),
      description: form.description.trim(),
      lyrics: form.lyrics.trim(),
      videoLink: form.videoLink.trim(),
      thumbnailUrl: form.thumbnailUrl.trim(),
      artistImage: form.artistImage.trim(),
      artistDescription: form.artistDescription.trim(),
      albumImage: form.albumImage.trim(),
      albumDescription: form.albumDescription.trim(),
      audioUrl: sourceTab.value === 'url' ? form.audioUrl.trim() : uploaded?.publicUrl || form.audioUrl,
      fileProvider: sourceTab.value === 'url' ? 'url' : 'supabase-storage',
      fileStoragePath: storedPath,
      fileSizeMb: uploaded?.fileSizeMb ?? Number(form.fileSizeMb),
      durationSeconds: Number(form.durationSeconds),
      sortOrder: Number(form.sortOrder),
      status: form.status,
    };
    if (!editing || coverTouched.value) {
      payload.imgbbDeleteUrl = coverDeleteUrl.value;
      payload.thumbnailMeta = coverMeta.value;
    }

    if (editing) await studioApi.updateMusic(id, payload);
    else await studioApi.createMusic(payload);
    recordSaved = true;
    editorOpen.value = false;
    pendingAudio.value = null;
    await load();
    notify(editing ? 'Track updated.' : 'Track created.', { tone: 'success' });
  } catch (cause) {
    if (uploaded && !recordSaved) await discardStudioAudio(uploaded.path);
    Object.assign(form, audioSnapshot);
    const message = messageOf(cause);
    editorError.value = message;
    notify(message, { tone: 'error', duration: 7000 });
    if (cause instanceof ApiError && cause.status === 401) authRequired.value = true;
  } finally {
    saving.value = false;
  }
}

const deleteTarget = ref<StudioMusicTrack | null>(null);
const deleting = ref(false);
const deleteError = ref('');

function requestDelete(track: StudioMusicTrack): void {
  deleteError.value = '';
  deleteTarget.value = track;
}

async function confirmDelete(): Promise<void> {
  const target = deleteTarget.value;
  if (!target || deleting.value) return;
  deleting.value = true;
  deleteError.value = '';
  try {
    const result = await studioApi.removeMusic(target.id);
    tracks.value = tracks.value.filter((track) => track.id !== target.id);
    deleteTarget.value = null;
    if (result.storageDeleted === false) {
      notify(`“${target.title}” was deleted, but its audio file could not be removed from Storage.`, { tone: 'warning', duration: 8000 });
    } else notify(`“${target.title}” was deleted.`, { tone: 'success' });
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
  <StudioShell active="music">
    <section aria-labelledby="music-heading">
      <div class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p class="text-xs font-bold uppercase tracking-[0.16em] text-brand">Multimedia library</p>
          <h2 id="music-heading" class="mt-1 text-2xl font-extrabold text-ink sm:text-3xl">Music</h2>
          <p class="mt-2 max-w-2xl text-sm text-muted sm:text-base">List, create, edit, and delete tracks in Supabase. Published tracks appear in the existing reader Music page.</p>
        </div>
        <div class="flex flex-wrap gap-2 self-start sm:self-auto">
          <button type="button" class="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-bold text-accentink transition hover:opacity-90 disabled:opacity-60" :disabled="loading || authRequired" @click="openEditor()"><i class="fa-solid fa-plus" aria-hidden="true"></i> New track</button>
          <button type="button" class="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-bold text-ink transition hover:border-brand hover:text-brand disabled:opacity-60" :disabled="loading" @click="load"><i :class="['fa-solid', loading ? 'fa-spinner fa-spin' : 'fa-rotate']" aria-hidden="true"></i> Refresh</button>
        </div>
      </div>

      <div v-if="error" class="mt-5 flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 sm:flex-row sm:items-center sm:justify-between" role="alert">
        <span>{{ error }}</span><button type="button" class="self-start rounded-lg border border-red-200 px-3 py-1.5 text-xs font-bold" @click="load">Try again</button>
      </div>

      <div v-if="authRequired" class="mt-6 rounded-2xl border border-line bg-surface p-8 text-center shadow-card">
        <span class="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-soft text-2xl text-brand"><i class="fa-solid fa-lock" aria-hidden="true"></i></span>
        <h3 class="mt-4 text-xl font-extrabold text-ink">Editorial sign-in required</h3>
        <p class="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">Your Studio session is missing or has expired. Music management requires the Music permission.</p>
        <a href="/dashboard/" class="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-bold text-accentink transition hover:opacity-90"><i class="fa-solid fa-right-to-bracket" aria-hidden="true"></i> Open editorial login</a>
      </div>

      <div v-else-if="loading" class="mt-6 grid min-h-64 place-items-center rounded-2xl border border-line bg-surface text-muted shadow-card" role="status"><span><i class="fa-solid fa-spinner fa-spin mr-2 text-brand" aria-hidden="true"></i>Loading music…</span></div>

      <template v-else>
        <div class="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <p class="text-sm font-semibold text-muted"><span class="font-extrabold text-ink">{{ tracks.length }}</span> track{{ tracks.length === 1 ? '' : 's' }} in Supabase</p>
          <div class="flex flex-col gap-2 sm:flex-row">
            <label class="relative block w-full sm:max-w-xs">
              <span class="sr-only">Search music</span><i class="fa-solid fa-magnifying-glass pointer-events-none absolute left-3 top-3.5 text-muted" aria-hidden="true"></i>
              <input v-model="query" type="search" placeholder="Search tracks, artists, albums…" class="min-h-11 w-full rounded-xl border border-line bg-background pl-10 pr-3 text-sm text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20" />
            </label>
            <label><span class="sr-only">Filter by status</span><select v-model="statusFilter" class="min-h-11 w-full rounded-xl border border-line bg-background px-3 text-sm text-ink outline-none focus:border-brand sm:w-auto"><option value="all">All statuses</option><option value="Pending">Pending</option><option value="Published">Published</option><option value="Rejected">Rejected</option></select></label>
          </div>
        </div>

        <div v-if="filteredTracks.length" class="mt-4">
          <DataTable :columns="columns" :rows="filteredTracks" :sort-key="sortKey" :sort-direction="sortDirection" @sort="sortBy">
            <template #thumbnailUrl="{ row }">
              <img v-if="row.thumbnailUrl" :src="row.thumbnailUrl" :alt="`${row.title} cover`" loading="lazy" referrerpolicy="no-referrer" class="h-16 w-16 rounded-lg border border-line bg-soft object-cover" />
              <span v-else class="grid h-16 w-16 place-items-center rounded-lg bg-soft text-xl text-brand" aria-label="No cover"><i class="fa-solid fa-music" aria-hidden="true"></i></span>
            </template>
            <template #title="{ row }"><div class="max-w-sm"><p class="font-bold text-ink">{{ row.title }}</p><p v-if="row.bnTitle" class="mt-0.5 text-xs font-normal text-muted">{{ row.bnTitle }}</p><p class="mt-1 text-xs font-normal text-muted">{{ formatDate(row.createdAt) }}</p></div></template>
            <template #artist="{ row }"><span class="text-sm text-ink2">{{ row.artist || '—' }}<span v-if="row.bnArtist" class="block text-xs text-muted">{{ row.bnArtist }}</span></span></template>
            <template #album="{ row }"><span class="text-sm text-muted">{{ row.album || '—' }}</span></template>
            <template #genre="{ row }"><span class="text-sm text-muted">{{ row.genre || '—' }}</span></template>
            <template #durationSeconds="{ row }"><span class="whitespace-nowrap text-sm text-ink2">{{ formatDuration(row.durationSeconds) }}<span v-if="row.fileSizeMb" class="block text-xs text-muted">{{ row.fileSizeMb }} MB</span></span></template>
            <template #status="{ row }"><span class="inline-flex rounded-full px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wide" :class="statusClass(row.status)">{{ row.status }}</span></template>
            <template #actions="{ row }">
              <div class="flex items-center justify-end gap-2">
                <button type="button" class="min-h-9 rounded-lg border border-line px-3 text-xs font-bold text-ink transition hover:border-brand hover:text-brand" :aria-label="`Edit ${row.title}`" @click="openEditor(row)"><i class="fa-solid fa-pen mr-1" aria-hidden="true"></i>Edit</button>
                <router-link v-if="row.status === 'Published'" :to="`/music?track=${row.id}`" class="inline-flex min-h-9 items-center rounded-lg px-2 text-xs font-bold text-link hover:underline" :aria-label="`Open ${row.title} in the public player`"><i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i></router-link>
                <button type="button" class="min-h-9 rounded-lg border border-red-200 px-3 text-xs font-bold text-red-600 transition hover:bg-red-50" :aria-label="`Delete ${row.title}`" @click="requestDelete(row)"><i class="fa-regular fa-trash-can mr-1" aria-hidden="true"></i>Delete</button>
              </div>
            </template>
          </DataTable>
        </div>
        <div v-else class="mt-4 grid min-h-56 place-items-center rounded-2xl border border-dashed border-line bg-surface p-8 text-center"><div><i class="fa-solid fa-music text-3xl text-brand" aria-hidden="true"></i><h3 class="mt-3 text-lg font-bold text-ink">No tracks found</h3><p class="mt-1 text-sm text-muted">Try another search or add a track.</p></div></div>
      </template>
    </section>

    <div v-if="editorOpen" class="fixed inset-0 z-[100] grid place-items-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-sm sm:p-6" role="presentation" @click.self="closeEditor">
      <section role="dialog" aria-modal="true" aria-labelledby="music-editor-title" class="max-h-[calc(100vh-2rem)] w-full max-w-5xl overflow-y-auto rounded-2xl border border-line bg-surface p-5 shadow-2xl sm:p-8">
        <div class="flex items-start justify-between gap-4">
          <div><p class="text-xs font-bold uppercase tracking-[0.16em] text-brand">Music library</p><h3 id="music-editor-title" class="mt-1 text-xl font-extrabold text-ink sm:text-2xl">{{ editingTrackId ? 'Edit track' : 'New track' }}</h3></div>
          <button type="button" class="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-muted hover:bg-soft hover:text-brand" aria-label="Close track editor" :disabled="saving || imageUploading" @click="closeEditor"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
        </div>
        <form class="mt-6 grid gap-5" @submit.prevent="saveMusic">
          <div class="grid gap-4 md:grid-cols-2">
            <label class="grid gap-2 text-sm font-bold text-ink">Title <span class="text-red-600">*</span><input v-model="form.title" required maxlength="250" class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" /></label>
            <label class="grid gap-2 text-sm font-bold text-ink">Bangla title<input v-model="form.bnTitle" maxlength="250" class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" /></label>
            <label class="grid gap-2 text-sm font-bold text-ink">Artist<input v-model="form.artist" maxlength="250" class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" /></label>
            <label class="grid gap-2 text-sm font-bold text-ink">Bangla artist<input v-model="form.bnArtist" maxlength="250" class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" /></label>
            <label class="grid gap-2 text-sm font-bold text-ink">Album<input v-model="form.album" maxlength="250" class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" /></label>
            <label class="grid gap-2 text-sm font-bold text-ink">Bangla album<input v-model="form.bnAlbum" maxlength="250" class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" /></label>
            <label class="grid gap-2 text-sm font-bold text-ink">Genre / category<input v-model="form.genre" maxlength="500" class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" /></label>
            <label class="grid gap-2 text-sm font-bold text-ink">Moderation status<select v-model="form.status" class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"><option value="Pending">Pending</option><option value="Published">Published</option><option value="Rejected">Rejected</option></select><span class="text-xs font-normal text-muted">Only Published tracks appear in the public player.</span></label>
            <label class="grid gap-2 text-sm font-bold text-ink">Duration (seconds)<input v-model.number="form.durationSeconds" type="number" min="0" step="1" class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" /></label>
            <label class="grid gap-2 text-sm font-bold text-ink">Sort order<input v-model.number="form.sortOrder" type="number" min="0" step="1" class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" /></label>
          </div>

          <div class="grid gap-4 rounded-2xl border border-line bg-soft/40 p-4 md:grid-cols-3">
            <div class="grid gap-2">
              <span class="text-sm font-bold text-ink">Cover / thumbnail</span>
              <div class="grid h-32 place-items-center overflow-hidden rounded-xl border border-line bg-soft text-muted"><img v-if="form.thumbnailUrl" :src="form.thumbnailUrl" alt="Cover preview" referrerpolicy="no-referrer" class="h-full w-full object-cover" /><i v-else class="fa-solid fa-music text-3xl" aria-hidden="true"></i></div>
              <label class="grid gap-1 text-xs font-semibold text-ink2">Image URL<input v-model="form.thumbnailUrl" type="url" maxlength="2048" placeholder="https://…" class="min-h-10 rounded-lg border border-line bg-background px-2 py-1 font-normal" :disabled="imageUploading || saving" @input="markCoverChanged" /></label>
              <label class="grid gap-1 text-xs font-semibold text-ink2">Or upload<input type="file" accept="image/jpeg,image/png,image/webp" class="w-full rounded-lg border border-line bg-background px-2 py-1 font-normal file:mr-2 file:rounded file:border-0 file:bg-soft file:px-2 file:py-1 file:font-bold" :disabled="imageUploading || saving" @change="imageFileChanged($event, 'cover')" /></label>
              <button v-if="form.thumbnailUrl" type="button" class="self-start min-h-8 rounded-lg border border-red-200 px-2 text-xs font-bold text-red-600 hover:bg-red-50 disabled:opacity-60" :disabled="imageUploading || saving" @click="clearCover">Remove cover</button>
            </div>
            <div class="grid gap-2">
              <span class="text-sm font-bold text-ink">Artist image</span>
              <label class="grid gap-1 text-xs font-semibold text-ink2">Image URL<input v-model="form.artistImage" type="url" maxlength="2048" placeholder="https://…" class="min-h-10 rounded-lg border border-line bg-background px-2 py-1 font-normal" :disabled="imageUploading || saving" /></label>
              <label class="grid gap-1 text-xs font-semibold text-ink2">Or upload<input type="file" accept="image/jpeg,image/png,image/webp" class="w-full rounded-lg border border-line bg-background px-2 py-1 font-normal file:mr-2 file:rounded file:border-0 file:bg-soft file:px-2 file:py-1 file:font-bold" :disabled="imageUploading || saving" @change="imageFileChanged($event, 'artist')" /></label>
              <button v-if="form.artistImage" type="button" class="self-start min-h-8 rounded-lg border border-red-200 px-2 text-xs font-bold text-red-600 hover:bg-red-50 disabled:opacity-60" :disabled="imageUploading || saving" @click="clearArtistImage">Remove artist image</button>
              <label class="grid gap-1 text-xs font-semibold text-ink2">Artist description<textarea v-model="form.artistDescription" rows="3" maxlength="10000" class="rounded-lg border border-line bg-background px-2 py-1 font-normal leading-5"></textarea></label>
            </div>
            <div class="grid gap-2">
              <span class="text-sm font-bold text-ink">Album image</span>
              <label class="grid gap-1 text-xs font-semibold text-ink2">Image URL<input v-model="form.albumImage" type="url" maxlength="2048" placeholder="https://…" class="min-h-10 rounded-lg border border-line bg-background px-2 py-1 font-normal" :disabled="imageUploading || saving" /></label>
              <label class="grid gap-1 text-xs font-semibold text-ink2">Or upload<input type="file" accept="image/jpeg,image/png,image/webp" class="w-full rounded-lg border border-line bg-background px-2 py-1 font-normal file:mr-2 file:rounded file:border-0 file:bg-soft file:px-2 file:py-1 file:font-bold" :disabled="imageUploading || saving" @change="imageFileChanged($event, 'album')" /></label>
              <button v-if="form.albumImage" type="button" class="self-start min-h-8 rounded-lg border border-red-200 px-2 text-xs font-bold text-red-600 hover:bg-red-50 disabled:opacity-60" :disabled="imageUploading || saving" @click="clearAlbumImage">Remove album image</button>
              <label class="grid gap-1 text-xs font-semibold text-ink2">Album description<textarea v-model="form.albumDescription" rows="3" maxlength="10000" class="rounded-lg border border-line bg-background px-2 py-1 font-normal leading-5"></textarea></label>
            </div>
          </div>
          <p v-if="imageUploading" class="text-xs font-normal text-brand" role="status"><i class="fa-solid fa-spinner fa-spin mr-1" aria-hidden="true"></i>Compressing and uploading image…</p>
          <p v-if="imageError" class="text-xs font-normal text-red-600" role="alert">{{ imageError }}</p>

          <div class="grid gap-3">
            <span class="text-sm font-bold text-ink">Audio file <span class="text-red-600">*</span></span>
            <div class="flex w-full max-w-md rounded-xl border border-line bg-soft p-1" role="tablist" aria-label="Audio source">
              <button v-for="tab in sourceTabs" :id="`music-source-tab-${tab.id}`" :key="tab.id" type="button" role="tab" :aria-selected="sourceTab === tab.id" :aria-controls="`music-source-panel-${tab.id}`" :tabindex="sourceTab === tab.id ? 0 : -1" :disabled="saving" class="min-h-10 flex-1 rounded-lg px-3 text-xs font-bold transition focus:outline-none focus:ring-2 focus:ring-brand disabled:opacity-60" :class="sourceTab === tab.id ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'" @click="selectSource(tab.id)" @keydown.left.prevent="selectSource(tab.id === 'upload' ? 'url' : 'upload')" @keydown.right.prevent="selectSource(tab.id === 'upload' ? 'url' : 'upload')">{{ tab.label }}</button>
            </div>
            <div v-if="sourceTab === 'upload'" id="music-source-panel-upload" role="tabpanel" aria-labelledby="music-source-tab-upload" class="grid gap-3 rounded-xl border border-line bg-background p-4">
              <label class="grid gap-2 text-sm font-semibold text-ink2">Choose audio<input type="file" accept="audio/*,.mp3,.m4a,.aac,.ogg,.wav,.flac,.webm,.mp4" class="w-full rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink file:mr-3 file:rounded-lg file:border-0 file:bg-soft file:px-3 file:py-2 file:font-bold file:text-ink2" :disabled="saving" @change="audioChanged" /></label>
              <p class="text-xs font-normal text-muted">MP3, M4A, AAC, OGG, WAV, FLAC, WebM, or MP4, up to 32 MB. The file uploads to the Supabase music bucket when you save.</p>
              <p v-if="keepingStoredAudio && !pendingAudio" class="text-xs font-normal text-muted">Keeping the current audio. Choose a new file to replace it on Save.</p>
              <p v-if="pendingAudio" class="text-xs font-semibold text-emerald-700" role="status">{{ audioNotice }}</p>
              <button v-if="pendingAudio" type="button" class="self-start min-h-9 rounded-lg border border-line px-3 text-xs font-bold text-ink hover:bg-soft disabled:opacity-60" :disabled="saving" @click="clearPendingAudio">Clear selected file</button>
              <a v-if="keepingStoredAudio && !pendingAudio && form.audioUrl" :href="form.audioUrl" target="_blank" rel="noopener noreferrer" class="self-start text-xs font-bold text-link hover:underline"><i class="fa-solid fa-arrow-up-right-from-square mr-1" aria-hidden="true"></i>Open current audio</a>
            </div>
            <div v-else id="music-source-panel-url" role="tabpanel" aria-labelledby="music-source-tab-url" class="grid gap-2 rounded-xl border border-line bg-background p-4">
              <label class="grid gap-2 text-sm font-semibold text-ink2">External audio URL<input v-model="form.audioUrl" type="url" maxlength="2048" placeholder="https://example.com/song.mp3" class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" :disabled="saving" /></label>
              <p class="text-xs font-normal text-muted">Use a public HTTP(S) audio URL. External files are not uploaded or size-checked by Supabase.</p>
            </div>
            <p v-if="audioError" class="text-xs font-normal text-red-600" role="alert">{{ audioError }}</p>
            <audio v-if="form.audioUrl" controls preload="metadata" :src="form.audioUrl" class="w-full"></audio>
            <label class="grid gap-2 text-sm font-bold text-ink">File size (MB)<input v-model.number="form.fileSizeMb" type="number" min="0" step="0.01" :disabled="sourceTab === 'upload'" class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 disabled:opacity-60" /></label>
          </div>

          <div class="grid gap-4 md:grid-cols-2">
            <label class="grid gap-2 text-sm font-bold text-ink">Video link<input v-model="form.videoLink" type="url" maxlength="2048" placeholder="https://youtube.com/watch?v=…" class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" /></label>
            <label class="grid gap-2 text-sm font-bold text-ink">Description<textarea v-model="form.description" rows="4" maxlength="10000" class="rounded-xl border border-line bg-background px-3 py-2 font-normal leading-6 text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"></textarea></label>
          </div>
          <label class="grid gap-2 text-sm font-bold text-ink">Lyrics<textarea v-model="form.lyrics" rows="7" maxlength="50000" placeholder="Song lyrics…" class="rounded-xl border border-line bg-background px-3 py-2 font-normal leading-6 text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"></textarea></label>
          <p v-if="editorError" class="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700" role="alert">{{ editorError }}</p>
          <div class="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" class="min-h-11 rounded-xl border border-line px-4 text-sm font-bold text-ink hover:bg-soft disabled:opacity-60" :disabled="saving || imageUploading" @click="closeEditor">Cancel</button>
            <button type="submit" class="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand px-5 text-sm font-bold text-accentink disabled:opacity-60" :disabled="saving || imageUploading"><i :class="['fa-solid', saving ? 'fa-spinner fa-spin' : 'fa-floppy-disk']" aria-hidden="true"></i>{{ saving ? 'Saving…' : 'Save track' }}</button>
          </div>
        </form>
      </section>
    </div>

    <div v-if="deleteTarget" class="fixed inset-0 z-[100] grid place-items-center bg-slate-950/60 p-4 backdrop-blur-sm" role="presentation" @click.self="!deleting && (deleteTarget = null)">
      <section role="alertdialog" aria-modal="true" aria-labelledby="delete-music-title" aria-describedby="delete-music-description" class="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-2xl">
        <span class="grid h-12 w-12 place-items-center rounded-xl bg-red-100 text-xl text-red-600"><i class="fa-regular fa-trash-can" aria-hidden="true"></i></span>
        <h2 id="delete-music-title" class="mt-4 text-xl font-extrabold text-ink">Delete this track?</h2>
        <p id="delete-music-description" class="mt-2 text-sm leading-6 text-muted"><strong class="text-ink">“{{ deleteTarget.title }}”</strong> will be removed from the music library. Its uploaded audio will also be removed when possible.</p>
        <p v-if="deleteTarget.fileProvider === 'supabase-storage'" class="mt-3 rounded-xl bg-soft p-3 text-xs leading-5 text-muted">If Storage cleanup is unavailable, the track record will still be deleted and you will receive a warning.</p>
        <p v-if="deleteError" class="mt-4 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700" role="alert">{{ deleteError }}</p>
        <div class="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" class="min-h-11 rounded-xl border border-line px-4 text-sm font-bold text-ink hover:bg-soft" :disabled="deleting" @click="deleteTarget = null">Cancel</button><button type="button" class="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 text-sm font-bold text-white transition hover:bg-red-700 disabled:opacity-60" :disabled="deleting" @click="confirmDelete"><i :class="['fa-regular', deleting ? 'fa-spinner fa-spin' : 'fa-trash-can']" aria-hidden="true"></i>{{ deleting ? 'Deleting…' : 'Yes, delete track' }}</button></div>
      </section>
    </div>
  </StudioShell>
</template>
