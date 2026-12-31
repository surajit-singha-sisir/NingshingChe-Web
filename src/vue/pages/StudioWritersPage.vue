<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import DataTable from '../components/dashboard/DataTable.vue';
import TableActions from '../components/dashboard/TableActions.vue';
import StudioShell from '../components/dashboard/StudioShell.vue';
import { ApiError } from '../api';
import { useMeta } from '../composables/useMeta';
import { useToast } from '../composables/useToast';
import { hasStudioSession, studioApi } from '../studio-api';
import type { DataTableColumn } from '../dashboard';
import type { StudioWriter, StudioWriterInput } from '../types';

useMeta(() => ({ title: 'Writers', path: '/studio/writers', noindex: true }));

const writers = ref<StudioWriter[]>([]);
const loading = ref(true);
const error = ref('');
const authRequired = ref(false);
const query = ref('');
const sortKey = ref('name');
const sortDirection = ref<'asc' | 'desc'>('asc');
const { notify } = useToast();

const columns: DataTableColumn[] = [
  { key: 'image', label: 'Profile' },
  { key: 'name', label: 'Writer', sortable: true },
  { key: 'designation', label: 'Role', sortable: true },
  { key: 'location', label: 'Location', sortable: true },
  { key: 'verified', label: 'Status' },
  { key: 'updatedAt', label: 'Updated', sortable: true },
  { key: 'actions', label: 'Action', class: 'text-right' },
];

const filteredWriters = computed(() => {
  const term = query.value.trim().toLocaleLowerCase();
  const direction = sortDirection.value === 'asc' ? 1 : -1;
  return writers.value
    .filter((writer) => {
      if (!term) return true;
      return [writer.name, writer.designation, writer.location, writer.description]
        .some((value) => value.toLocaleLowerCase().includes(term));
    })
    .sort((left, right) => {
      const a = String(left[sortKey.value as keyof StudioWriter] ?? '');
      const b = String(right[sortKey.value as keyof StudioWriter] ?? '');
      return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }) * direction;
    });
});

function sortBy(key: string): void {
  if (!['name', 'designation', 'location', 'updatedAt'].includes(key)) return;
  if (sortKey.value === key) sortDirection.value = sortDirection.value === 'asc' ? 'desc' : 'asc';
  else {
    sortKey.value = key;
    sortDirection.value = 'asc';
  }
}

function messageOf(cause: unknown): string {
  return cause instanceof ApiError ? cause.message : 'The writer request could not be completed.';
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
    const result = await studioApi.writers();
    writers.value = result.items;
  } catch (cause) {
    if (cause instanceof ApiError && cause.status === 401) authRequired.value = true;
    else error.value = messageOf(cause);
  } finally {
    loading.value = false;
  }
}

function formatDate(value: string): string {
  if (!value) return 'Not available';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

const editorOpen = ref(false);
const editingWriterId = ref('');
const saving = ref(false);
const editorError = ref('');
const form = reactive<Required<StudioWriterInput>>({
  title: '',
  image: '',
  designation: '',
  description: '',
  location: '',
  isVerified: false,
});

function openEditor(writer?: StudioWriter): void {
  editingWriterId.value = writer?.id || '';
  Object.assign(form, {
    title: writer?.name || '',
    image: writer?.image || '',
    designation: writer?.designation || '',
    description: writer?.description || '',
    location: writer?.location || '',
    isVerified: writer?.verified || false,
  });
  editorError.value = '';
  editorOpen.value = true;
}

function closeEditor(): void {
  if (!saving.value) editorOpen.value = false;
}

async function saveWriter(): Promise<void> {
  if (saving.value) return;
  if (!form.title.trim()) {
    editorError.value = 'Writer name is required.';
    return;
  }
  saving.value = true;
  editorError.value = '';
  const payload: StudioWriterInput = {
    title: form.title.trim(),
    image: form.image.trim(),
    designation: form.designation.trim(),
    description: form.description.trim(),
    location: form.location.trim(),
    isVerified: form.isVerified,
  };
  try {
    if (editingWriterId.value) await studioApi.updateWriter(editingWriterId.value, payload);
    else await studioApi.createWriter(payload);
    editorOpen.value = false;
    await load();
    notify(editingWriterId.value ? 'Writer profile updated.' : 'Writer profile created.', { tone: 'success' });
  } catch (cause) {
    const message = messageOf(cause);
    editorError.value = message;
    notify(message, { tone: 'error', duration: 7000 });
    if (cause instanceof ApiError && cause.status === 401) authRequired.value = true;
  } finally {
    saving.value = false;
  }
}

const deleteTarget = ref<StudioWriter | null>(null);
const deleting = ref(false);
const deleteError = ref('');

function requestDelete(writer: StudioWriter): void {
  deleteError.value = '';
  deleteTarget.value = writer;
}

async function confirmDelete(): Promise<void> {
  const target = deleteTarget.value;
  if (!target || deleting.value) return;
  deleting.value = true;
  deleteError.value = '';
  try {
    await studioApi.removeWriter(target.id);
    writers.value = writers.value.filter((writer) => writer.id !== target.id);
    deleteTarget.value = null;
    notify(`“${target.name}” was deleted.`, { tone: 'success' });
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
  <StudioShell active="writers">
    <section aria-labelledby="writers-heading">
      <div class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p class="text-xs font-bold uppercase tracking-[0.16em] text-brand">People & profiles</p>
          <h2 id="writers-heading" class="mt-1 text-2xl font-extrabold text-ink sm:text-3xl">Writers</h2>
          <p class="mt-2 max-w-2xl text-sm text-muted sm:text-base">Writer profiles loaded from Supabase <code>authors</code> through the protected Studio API.</p>
        </div>
        <div class="flex flex-wrap gap-2 self-start sm:self-auto">
          <button type="button" class="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-sm font-bold text-accentink transition hover:opacity-90 disabled:opacity-60" :disabled="loading || authRequired" @click="openEditor()"><i class="fa-solid fa-plus" aria-hidden="true"></i> New writer</button>
          <button type="button" class="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-bold text-ink transition hover:border-brand hover:text-brand disabled:opacity-60" :disabled="loading" @click="load"><i :class="['fa-solid', loading ? 'fa-spinner fa-spin' : 'fa-rotate']" aria-hidden="true"></i> Refresh</button>
        </div>
      </div>

      <div v-if="error" class="mt-5 flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 sm:flex-row sm:items-center sm:justify-between" role="alert">
        <span>{{ error }}</span><button type="button" class="self-start rounded-lg border border-red-200 px-3 py-1.5 text-xs font-bold" @click="load">Try again</button>
      </div>

      <div v-if="authRequired" class="mt-6 rounded-2xl border border-line bg-surface p-8 text-center shadow-card">
        <span class="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-soft text-2xl text-brand"><i class="fa-solid fa-lock" aria-hidden="true"></i></span>
        <h3 class="mt-4 text-xl font-extrabold text-ink">Editorial sign-in required</h3>
        <p class="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">Your Studio session is missing or has expired. Writer management requires an Authors editor.</p>
        <a href="/dashboard/" class="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-bold text-accentink transition hover:opacity-90"><i class="fa-solid fa-right-to-bracket" aria-hidden="true"></i> Open editorial login</a>
      </div>

      <div v-else-if="loading" class="mt-6 grid min-h-64 place-items-center rounded-2xl border border-line bg-surface text-muted shadow-card" role="status"><span><i class="fa-solid fa-spinner fa-spin mr-2 text-brand" aria-hidden="true"></i>Loading writer profiles…</span></div>

      <template v-else>
        <div class="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p class="text-sm font-semibold text-muted"><span class="font-extrabold text-ink">{{ writers.length }}</span> writer{{ writers.length === 1 ? '' : 's' }} in Supabase</p>
          <label class="relative block w-full max-w-sm">
            <span class="sr-only">Search writers</span><i class="fa-solid fa-magnifying-glass pointer-events-none absolute left-3 top-3.5 text-muted" aria-hidden="true"></i>
            <input v-model="query" type="search" placeholder="Search writers…" class="min-h-11 w-full rounded-xl border border-line bg-background pl-10 pr-3 text-sm text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20" />
          </label>
        </div>

        <div v-if="filteredWriters.length" class="mt-4">
          <DataTable :columns="columns" :rows="filteredWriters" :sort-key="sortKey" :sort-direction="sortDirection" @sort="sortBy">
            <template #image="{ row }">
              <img v-if="row.image" :src="row.image" :alt="`${row.name} profile`" loading="lazy" referrerpolicy="no-referrer" class="h-14 w-14 rounded-xl border border-line bg-soft object-cover" />
              <span v-else class="grid h-14 w-14 place-items-center rounded-xl bg-soft text-xl text-brand" aria-label="No profile image"><i class="fa-regular fa-user" aria-hidden="true"></i></span>
            </template>
            <template #name="{ row }"><span class="font-bold text-ink">{{ row.name || 'Unnamed writer' }}</span></template>
            <template #designation="{ row }"><span class="text-sm text-ink2">{{ row.designation || 'Not provided' }}</span></template>
            <template #location="{ row }"><span class="text-sm text-muted">{{ row.location || '—' }}</span></template>
            <template #verified="{ row }"><span class="rounded-full px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wide" :class="row.verified ? 'bg-emerald-100 text-emerald-700' : 'bg-soft text-muted'">{{ row.verified ? 'Verified' : 'Unverified' }}</span></template>
            <template #updatedAt="{ row }"><span class="whitespace-nowrap text-xs text-muted">{{ formatDate(row.updatedAt) }}</span></template>
            <template #actions="{ row }">
              <TableActions :edit-label="`Edit ${row.name}`" :delete-label="`Delete ${row.name}`" @edit="openEditor(row)" @delete="requestDelete(row)" />
            </template>
          </DataTable>
        </div>
        <div v-else class="mt-4 grid min-h-56 place-items-center rounded-2xl border border-dashed border-line bg-surface p-8 text-center"><div><i class="fa-solid fa-users text-3xl text-brand" aria-hidden="true"></i><h3 class="mt-3 text-lg font-bold text-ink">No writers found</h3><p class="mt-1 text-sm text-muted">Try another search or add a writer profile.</p></div></div>
      </template>
    </section>

    <div v-if="editorOpen" class="fixed inset-0 z-[100] grid place-items-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-sm" role="presentation" @click.self="closeEditor">
      <section role="dialog" aria-modal="true" aria-labelledby="writer-editor-title" class="w-full max-w-2xl rounded-2xl border border-line bg-surface p-6 shadow-2xl">
        <div class="flex items-start justify-between gap-4"><div><p class="text-xs font-bold uppercase tracking-[0.16em] text-brand">Writer profile</p><h3 id="writer-editor-title" class="mt-1 text-xl font-extrabold text-ink">{{ editingWriterId ? 'Edit writer' : 'New writer' }}</h3></div><button type="button" class="grid h-9 w-9 place-items-center rounded-xl text-muted hover:bg-soft hover:text-brand" aria-label="Close writer editor" :disabled="saving" @click="closeEditor"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button></div>
        <form class="mt-5 grid gap-4" @submit.prevent="saveWriter">
          <label class="grid gap-2 text-sm font-bold text-ink">Writer name<input v-model="form.title" required maxlength="200" class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" /></label>
          <label class="grid gap-2 text-sm font-bold text-ink">Profile image URL<input v-model="form.image" type="url" maxlength="2048" placeholder="https://…" class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" /></label>
          <div class="grid gap-4 sm:grid-cols-2">
            <label class="grid gap-2 text-sm font-bold text-ink">Role / designation<input v-model="form.designation" maxlength="500" class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" /></label>
            <label class="grid gap-2 text-sm font-bold text-ink">Location<input v-model="form.location" maxlength="500" class="min-h-11 rounded-xl border border-line bg-background px-3 py-2 font-normal text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20" /></label>
          </div>
          <label class="grid gap-2 text-sm font-bold text-ink">Biography<textarea v-model="form.description" rows="5" maxlength="20000" class="rounded-xl border border-line bg-background px-3 py-2 font-normal leading-6 text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"></textarea></label>
          <label class="flex items-center gap-3 rounded-xl bg-soft px-4 py-3 text-sm font-semibold text-ink2"><input v-model="form.isVerified" type="checkbox" class="h-4 w-4 accent-[var(--color-brand)]" /> Verified writer</label>
          <p v-if="editorError" class="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700" role="alert">{{ editorError }}</p>
          <div class="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" class="min-h-11 rounded-xl border border-line px-4 text-sm font-bold text-ink hover:bg-soft" :disabled="saving" @click="closeEditor">Cancel</button><button type="submit" class="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand px-5 text-sm font-bold text-accentink disabled:opacity-60"><i :class="['fa-solid', saving ? 'fa-spinner fa-spin' : 'fa-floppy-disk']" aria-hidden="true"></i>{{ saving ? 'Saving…' : 'Save writer' }}</button></div>
        </form>
      </section>
    </div>

    <div v-if="deleteTarget" class="fixed inset-0 z-[100] grid place-items-center bg-slate-950/60 p-4 backdrop-blur-sm" role="presentation" @click.self="!deleting && (deleteTarget = null)">
      <section role="alertdialog" aria-modal="true" aria-labelledby="delete-writer-title" aria-describedby="delete-writer-description" class="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-2xl">
        <span class="grid h-12 w-12 place-items-center rounded-xl bg-red-100 text-xl text-red-600"><i class="fa-regular fa-trash-can" aria-hidden="true"></i></span>
        <h2 id="delete-writer-title" class="mt-4 text-xl font-extrabold text-ink">Delete this writer?</h2>
        <p id="delete-writer-description" class="mt-2 text-sm leading-6 text-muted"><strong class="text-ink">“{{ deleteTarget.name }}”</strong> will be permanently deleted. If articles are linked to this writer, deletion will be blocked until they are reassigned.</p>
        <p v-if="deleteError" class="mt-4 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700" role="alert">{{ deleteError }}</p>
        <div class="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" class="min-h-11 rounded-xl border border-line px-4 text-sm font-bold text-ink hover:bg-soft" :disabled="deleting" @click="deleteTarget = null">Cancel</button><button type="button" class="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 text-sm font-bold text-white transition hover:bg-red-700 disabled:opacity-60" :disabled="deleting" @click="confirmDelete"><i :class="['fa-regular', deleting ? 'fa-spinner fa-spin' : 'fa-trash-can']" aria-hidden="true"></i>{{ deleting ? 'Deleting…' : 'Yes, delete writer' }}</button></div>
      </section>
    </div>
  </StudioShell>
</template>
