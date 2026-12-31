<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { ApiError } from '../../api';
import { useToast } from '../../composables/useToast';
import { hasStudioSession, studioApi } from '../../studio-api';
import type {
  StudioTranslationFile,
  StudioTranslationInputRow,
  StudioTranslationRow,
} from '../../types';

type Filter = 'all' | 'missing' | 'changed';
const PAGE_SIZE = 50;
const rows = ref<StudioTranslationRow[]>([]);
const savedRows = ref<StudioTranslationRow[]>([]);
const files = ref<StudioTranslationFile[]>([]);
const loading = ref(true);
const authRequired = ref(false);
const error = ref('');
const query = ref('');
const filter = ref<Filter>('all');
const page = ref(1);
const saving = ref(false);
const exporting = ref(false);
const importing = ref(false);
const importOpen = ref(false);
const importCsv = ref('');
const { notify } = useToast();

const filters: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'missing', label: 'Missing' },
  { id: 'changed', label: 'Changed' },
];

const savedBpy = computed(() => new Map(savedRows.value.map((row) => [row.key, row.bpy] as const)));
const dirtyCount = computed(() => rows.value.filter((row) => row.bpy !== (savedBpy.value.get(row.key) ?? '')).length);
const isDirty = computed(() => dirtyCount.value > 0);
const translatedCount = computed(() => rows.value.filter((row) => row.bpy.trim()).length);
const lastUpdated = computed(() => files.value.find((file) => file.lang === 'bpy')?.updatedAt || '');

const visibleRows = computed(() => {
  const term = query.value.trim().toLocaleLowerCase();
  return rows.value.filter((row) => {
    if (filter.value === 'missing' && row.bpy.trim()) return false;
    if (filter.value === 'changed' && row.bpy === (savedBpy.value.get(row.key) ?? '')) return false;
    if (term && ![row.key, row.bpy, row.bn, row.en].some((value) => value.toLocaleLowerCase().includes(term))) return false;
    return true;
  });
});
const pageCount = computed(() => Math.max(1, Math.ceil(visibleRows.value.length / PAGE_SIZE)));
const safePage = computed(() => Math.min(page.value, pageCount.value));
const pagedRows = computed(() => visibleRows.value.slice((safePage.value - 1) * PAGE_SIZE, safePage.value * PAGE_SIZE));

watch([query, filter], () => { page.value = 1; });
watch(pageCount, (count) => { if (page.value > count) page.value = count; });

function copyRows(source: StudioTranslationRow[]): StudioTranslationRow[] {
  return source.map((row) => ({ ...row }));
}

function messageOf(cause: unknown): string {
  return cause instanceof ApiError ? cause.message : 'The translation request could not be completed.';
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
    const result = await studioApi.translations();
    rows.value = copyRows(result.rows);
    savedRows.value = copyRows(result.rows);
    files.value = result.files;
  } catch (cause) {
    if (cause instanceof ApiError && cause.status === 401) authRequired.value = true;
    else error.value = messageOf(cause);
  } finally {
    loading.value = false;
  }
}

function updateBpy(row: StudioTranslationRow, event: Event): void {
  row.bpy = (event.target as HTMLTextAreaElement).value;
}

function discardChanges(): void {
  rows.value = copyRows(savedRows.value);
  notify('Unsaved Bishnupriya Manipuri edits were discarded.', { tone: 'info' });
}

async function save(): Promise<void> {
  if (!isDirty.value || saving.value) return;
  saving.value = true;
  try {
    const input: StudioTranslationInputRow[] = rows.value.map((row) => ({ key: row.key, bpy: row.bpy }));
    const result = await studioApi.updateTranslation('bpy', input);
    await load();
    notify(result.changed ? `Saved ${result.rowCount} Bishnupriya Manipuri translations.` : 'No translation changes were needed.', { tone: 'success' });
  } catch (cause) {
    notify(messageOf(cause), { tone: 'error', duration: 7000 });
  } finally {
    saving.value = false;
  }
}

async function exportCsv(): Promise<void> {
  if (exporting.value) return;
  exporting.value = true;
  try {
    // The endpoint performs a fresh app_language_files read. The edited grid is
    // intentionally not passed to this action.
    const result = await studioApi.exportTranslations();
    const blob = new Blob([result.csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = result.filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
    notify('Exported the latest language files from Supabase.', { tone: 'success' });
  } catch (cause) {
    notify(messageOf(cause), { tone: 'error', duration: 7000 });
  } finally {
    exporting.value = false;
  }
}

function openImport(): void {
  importCsv.value = '';
  importOpen.value = true;
}

async function readImportFile(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  if (file.size > 2_000_000) {
    notify('Choose a CSV file smaller than 2 MB.', { tone: 'warning' });
    input.value = '';
    return;
  }
  try {
    importCsv.value = await file.text();
    notify(`Loaded ${file.name}. Review it before importing.`, { tone: 'info' });
  } catch {
    notify('The selected CSV file could not be read.', { tone: 'error' });
  }
}

async function runImport(): Promise<void> {
  if (!importCsv.value.trim()) {
    notify('Choose a CSV file or paste CSV text first.', { tone: 'warning' });
    return;
  }
  if (importing.value) return;
  importing.value = true;
  try {
    const result = await studioApi.importTranslations(importCsv.value);
    importOpen.value = false;
    importCsv.value = '';
    await load();
    notify(result.changed ? `Imported ${result.rowCount} Bishnupriya Manipuri translations.` : 'The CSV matched the latest files; no changes were needed.', { tone: 'success' });
  } catch (cause) {
    // In particular, read_only_language_changed arrives here as a toast and the
    // dialog stays open so the operator can correct the sheet.
    notify(messageOf(cause), { tone: 'error', duration: 8000 });
  } finally {
    importing.value = false;
  }
}

function formatUpdated(value: string): string {
  if (!value) return 'Not available';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

onMounted(load);
</script>

<template>
  <section aria-labelledby="translation-heading">
    <div class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p class="text-xs font-bold uppercase tracking-[0.16em] text-brand">Language files</p>
        <h2 id="translation-heading" class="mt-1 text-2xl font-extrabold text-ink sm:text-3xl">Translation</h2>
        <p class="mt-2 max-w-2xl text-sm text-muted sm:text-base">Edit Bishnupriya Manipuri and exchange the latest Supabase language files as CSV.</p>
      </div>
      <div class="flex flex-wrap gap-2 self-start sm:self-auto">
        <button type="button" class="inline-flex min-h-10 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-bold text-ink transition hover:border-brand hover:text-brand disabled:opacity-60" :disabled="loading || exporting" @click="exportCsv">
          <i :class="['fa-solid', exporting ? 'fa-spinner fa-spin' : 'fa-file-export', 'text-brand']" aria-hidden="true"></i>{{ exporting ? 'Exporting…' : 'Export CSV' }}
        </button>
        <button type="button" class="inline-flex min-h-10 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-bold text-ink transition hover:border-brand hover:text-brand" @click="openImport">
          <i class="fa-solid fa-file-import text-brand" aria-hidden="true"></i> Import CSV
        </button>
      </div>
    </div>

    <div v-if="authRequired" class="mt-6 rounded-2xl border border-line bg-surface p-8 text-center shadow-card">
      <span class="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-soft text-2xl text-brand"><i class="fa-solid fa-lock" aria-hidden="true"></i></span>
      <h3 class="mt-4 text-xl font-extrabold text-ink">Editorial sign-in required</h3>
      <p class="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">Your Studio session is missing or has expired. Translation files can only be managed by a Settings editor.</p>
      <a href="/dashboard/" class="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-bold text-accentink transition hover:opacity-90"><i class="fa-solid fa-right-to-bracket" aria-hidden="true"></i> Open editorial login</a>
    </div>

    <div v-else-if="loading" class="mt-6 grid min-h-64 place-items-center rounded-2xl border border-line bg-surface text-muted shadow-card" role="status"><span><i class="fa-solid fa-spinner fa-spin mr-2 text-brand" aria-hidden="true"></i>Loading the latest language files…</span></div>

    <div v-else>
      <div v-if="error" class="mt-5 flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 sm:flex-row sm:items-center sm:justify-between" role="alert">
        <span>{{ error }}</span><button type="button" class="self-start rounded-lg border border-red-200 px-3 py-1.5 text-xs font-bold" @click="load">Try again</button>
      </div>

      <div class="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div class="rounded-2xl border border-line bg-surface p-4"><p class="text-xs font-bold uppercase tracking-wider text-muted">Strings</p><p class="mt-2 text-2xl font-extrabold text-ink">{{ rows.length }}</p></div>
        <div class="rounded-2xl border border-line bg-surface p-4"><p class="text-xs font-bold uppercase tracking-wider text-muted">Translated</p><p class="mt-2 text-2xl font-extrabold text-ink">{{ translatedCount }}</p></div>
        <div class="rounded-2xl border border-line bg-surface p-4"><p class="text-xs font-bold uppercase tracking-wider text-muted">Unsaved edits</p><p class="mt-2 text-2xl font-extrabold" :class="dirtyCount ? 'text-amber-600' : 'text-ink'">{{ dirtyCount }}</p></div>
        <div class="rounded-2xl border border-line bg-surface p-4"><p class="text-xs font-bold uppercase tracking-wider text-muted">Last Bpy update</p><p class="mt-2 text-xs font-semibold leading-5 text-ink2">{{ formatUpdated(lastUpdated) }}</p></div>
      </div>

      <div class="mt-5 rounded-2xl border border-line bg-surface p-4 shadow-card sm:p-5">
        <div class="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <label class="relative block w-full max-w-xl">
            <span class="sr-only">Search translations</span><i class="fa-solid fa-magnifying-glass pointer-events-none absolute left-3 top-3.5 text-muted" aria-hidden="true"></i>
            <input v-model="query" type="search" placeholder="Search a key or translation…" class="min-h-11 w-full rounded-xl border border-line bg-background pl-10 pr-3 text-sm text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20" />
          </label>
          <div class="flex flex-wrap items-center gap-2">
            <button v-for="option in filters" :key="option.id" type="button" class="min-h-9 rounded-lg px-3 text-xs font-bold transition" :class="filter === option.id ? 'bg-brand text-accentink' : 'border border-line text-muted hover:text-brand'" @click="filter = option.id">{{ option.label }}</button>
          </div>
        </div>
        <div class="mt-4 flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p class="text-xs leading-5 text-muted"><i class="fa-solid fa-lock mr-1.5 text-brand" aria-hidden="true"></i><strong class="text-ink2">bpy</strong> is editable. <strong class="text-ink2">bn</strong> and <strong class="text-ink2">en</strong> are read-only. Import ignores spacing-only differences, but wording and punctuation mismatches are rejected.</p>
          <div class="flex shrink-0 flex-wrap gap-2">
            <button v-if="isDirty" type="button" class="min-h-10 rounded-xl border border-line px-4 text-xs font-bold text-muted transition hover:text-brand" :disabled="saving" @click="discardChanges">Discard</button>
            <button type="button" class="inline-flex min-h-10 items-center gap-2 rounded-xl bg-brand px-4 text-sm font-bold text-accentink transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50" :disabled="!isDirty || saving" @click="save"><i :class="['fa-solid', saving ? 'fa-spinner fa-spin' : 'fa-floppy-disk']" aria-hidden="true"></i>{{ saving ? 'Saving…' : 'Save changes' }}</button>
          </div>
        </div>
      </div>

      <div class="mt-5 overflow-x-auto rounded-2xl border border-line bg-surface shadow-card">
        <table class="w-full min-w-[1050px] border-collapse text-left">
          <thead class="bg-soft/70"><tr class="text-xs font-bold uppercase tracking-wider text-muted"><th scope="col" class="w-16 px-4 py-3">#</th><th scope="col" class="w-64 px-4 py-3">Key / source</th><th scope="col" class="px-4 py-3 text-brand">Bishnupriya Manipuri · editable</th><th scope="col" class="px-4 py-3">Bangla · read-only</th><th scope="col" class="px-4 py-3">English · read-only</th></tr></thead>
          <tbody>
            <tr v-for="(row, index) in pagedRows" :key="row.key" class="align-top transition hover:bg-soft/40">
              <td class="border-b border-line px-4 py-3 text-xs font-bold text-muted">{{ (safePage - 1) * PAGE_SIZE + index + 1 }}</td>
              <td class="border-b border-line px-4 py-3"><p class="break-words text-xs font-semibold leading-5 text-ink2" dir="auto">{{ row.key }}</p></td>
              <td class="border-b border-line px-4 py-3"><textarea :value="row.bpy" rows="2" dir="auto" spellcheck="false" :aria-label="`Bishnupriya Manipuri translation for ${row.key}`" class="w-full min-w-56 resize-y rounded-xl border border-line bg-background px-3 py-2 text-sm leading-6 text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20" @input="updateBpy(row, $event)"></textarea></td>
              <td class="border-b border-line px-4 py-3"><input :value="row.bn || row.key" readonly aria-readonly="true" dir="auto" class="w-full min-w-48 cursor-not-allowed rounded-xl border border-transparent bg-soft/60 px-3 py-2 text-sm leading-6 text-muted outline-none" :aria-label="`Read-only Bangla value for ${row.key}`" /><span v-if="!row.bn" class="mt-1 block text-[0.65rem] font-semibold text-muted">No stored override · showing key</span></td>
              <td class="border-b border-line px-4 py-3"><input :value="row.en" readonly aria-readonly="true" dir="auto" placeholder="Not translated" class="w-full min-w-48 cursor-not-allowed rounded-xl border border-transparent bg-soft/60 px-3 py-2 text-sm leading-6 text-muted outline-none placeholder:text-muted/70" :aria-label="`Read-only English value for ${row.key}`" /></td>
            </tr>
          </tbody>
        </table>
        <div v-if="!pagedRows.length" class="grid min-h-48 place-items-center p-8 text-center text-sm text-muted"><span><i class="fa-solid fa-magnifying-glass mb-3 block text-2xl text-brand" aria-hidden="true"></i>No translations match this search or filter.</span></div>
      </div>

      <div class="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p class="text-xs font-semibold text-muted">Showing {{ pagedRows.length }} of {{ visibleRows.length }} matching strings · {{ rows.length }} total</p>
        <div class="flex items-center gap-2"><button type="button" class="min-h-9 rounded-lg border border-line px-3 text-xs font-bold text-ink disabled:opacity-40" :disabled="safePage <= 1" @click="page -= 1">Previous</button><span class="px-2 text-xs font-bold text-muted">Page {{ safePage }} / {{ pageCount }}</span><button type="button" class="min-h-9 rounded-lg border border-line px-3 text-xs font-bold text-ink disabled:opacity-40" :disabled="safePage >= pageCount" @click="page += 1">Next</button></div>
      </div>
    </div>

    <div v-if="importOpen" class="fixed inset-0 z-[100] grid place-items-center bg-slate-950/60 p-4 backdrop-blur-sm" role="presentation" @click.self="!importing && (importOpen = false)">
      <section role="dialog" aria-modal="true" aria-labelledby="import-title" class="w-full max-w-2xl rounded-2xl border border-line bg-surface p-6 shadow-2xl">
        <div class="flex items-start justify-between gap-4"><div><p class="text-xs font-bold uppercase tracking-[0.16em] text-brand">CSV import</p><h3 id="import-title" class="mt-1 text-xl font-extrabold text-ink">Import translations</h3></div><button type="button" class="grid h-9 w-9 place-items-center rounded-xl text-muted hover:bg-soft hover:text-brand" aria-label="Close import dialog" :disabled="importing" @click="importOpen = false"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button></div>
        <p class="mt-3 text-sm leading-6 text-muted">Use an exported <code class="rounded bg-soft px-1.5 py-0.5 text-xs text-ink2">#,bpy,bn,en,key</code> sheet or a single <code class="rounded bg-soft px-1.5 py-0.5 text-xs text-ink2">key,value</code> file for Bishnupriya Manipuri. Only known keys are merged.</p>
        <label class="mt-5 block text-sm font-bold text-ink" for="translation-csv-file">Choose CSV file</label>
        <input id="translation-csv-file" type="file" accept=".csv,text/csv" class="mt-2 block w-full rounded-xl border border-line bg-background p-2 text-sm text-muted file:mr-3 file:rounded-lg file:border-0 file:bg-soft file:px-3 file:py-2 file:text-xs file:font-bold file:text-brand" @change="readImportFile" />
        <label class="mt-5 block text-sm font-bold text-ink" for="translation-csv-text">Or paste CSV</label>
        <textarea id="translation-csv-text" v-model="importCsv" rows="10" spellcheck="false" placeholder="#,bpy,bn,en,key" class="mt-2 w-full resize-y rounded-xl border border-line bg-background p-3 font-mono text-xs leading-5 text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"></textarea>
        <p class="mt-3 rounded-xl bg-soft p-3 text-xs leading-5 text-muted"><i class="fa-solid fa-shield-halved mr-1.5 text-brand" aria-hidden="true"></i>If Bangla or English differs from the latest stored value, the import stops and a toast explains the mismatch. Spacing-only differences are allowed; every other difference, including repeating the key, is rejected.</p>
        <div class="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end"><button type="button" class="min-h-11 rounded-xl border border-line px-4 text-sm font-bold text-ink hover:bg-soft" :disabled="importing" @click="importOpen = false">Cancel</button><button type="button" class="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand px-5 text-sm font-bold text-accentink disabled:opacity-60" :disabled="importing" @click="runImport"><i :class="['fa-solid', importing ? 'fa-spinner fa-spin' : 'fa-file-import']" aria-hidden="true"></i>{{ importing ? 'Importing…' : 'Import CSV' }}</button></div>
      </section>
    </div>
  </section>
</template>
