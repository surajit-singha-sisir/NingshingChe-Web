import { readonly, ref } from 'vue';

export type LibraryKind = 'article' | 'book' | 'track';
export interface LibraryItem {
  kind: LibraryKind;
  id: string;
  title: string;
  path: string;
  image: string;
  meta: string;
  date: string;
}

const saved = ref<LibraryItem[]>([]);
const history = ref<LibraryItem[]>([]);
const loved = ref<string[]>([]);
const loaded = ref(false);
const SAVED_KEY = 'nc.saved.v1';
const HISTORY_KEY = 'nc.history.v1';
const LOVED_KEY = 'nc.music.loved.v1';

function browser(): boolean { return !import.meta.env.SSR && typeof window !== 'undefined'; }
function read(key: string): LibraryItem[] {
  if (!browser()) return [];
  try {
    const value = JSON.parse(localStorage.getItem(key) || '[]') as unknown;
    return Array.isArray(value) ? value.filter((item): item is LibraryItem => Boolean(item && typeof item === 'object' && 'id' in item && 'kind' in item)) : [];
  } catch { return []; }
}
function write(key: string, value: unknown): void {
  if (!browser()) return;
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* keep the in-memory library */ }
}
function same(item: LibraryItem, kind: LibraryKind, id: string): boolean { return item.kind === kind && item.id === id; }

export function initializeReaderLibrary(): void {
  if (!browser() || loaded.value) return;
  loaded.value = true;
  saved.value = read(SAVED_KEY);
  history.value = read(HISTORY_KEY);
  try {
    const storedLoves = JSON.parse(localStorage.getItem(LOVED_KEY) || '[]') as unknown;
    if (Array.isArray(storedLoves)) loved.value = storedLoves.filter((id): id is string => typeof id === 'string');
  } catch { loved.value = []; }
}

export function isSaved(kind: LibraryKind, id: string): boolean {
  return saved.value.some((item) => same(item, kind, id));
}

export function toggleSaved(item: LibraryItem): boolean {
  initializeReaderLibrary();
  const exists = saved.value.some((entry) => same(entry, item.kind, item.id));
  saved.value = exists ? saved.value.filter((entry) => !same(entry, item.kind, item.id)) : [item, ...saved.value];
  write(SAVED_KEY, saved.value);
  return !exists;
}

export function removeSaved(kind: LibraryKind, id: string): void {
  saved.value = saved.value.filter((entry) => !same(entry, kind, id));
  write(SAVED_KEY, saved.value);
}

export function itemsOf(kind: LibraryKind): LibraryItem[] {
  return saved.value.filter((item) => item.kind === kind);
}

export function allSaved(): LibraryItem[] { return saved.value; }

export function addHistory(item: LibraryItem): void {
  initializeReaderLibrary();
  history.value = [item, ...history.value.filter((entry) => !same(entry, item.kind, item.id))].slice(0, 100);
  write(HISTORY_KEY, history.value);
}

export function allHistory(): LibraryItem[] { return history.value; }
export function clearHistory(): void { history.value = []; write(HISTORY_KEY, []); }

export function isLoved(id: string): boolean {
  return loved.value.includes(id);
}
export function setLoved(id: string, value: boolean): void {
  initializeReaderLibrary();
  loved.value = value ? [...new Set([...loved.value, id])] : loved.value.filter((trackId) => trackId !== id);
  write(LOVED_KEY, loved.value);
}
export function lovedIds(): string[] { return [...loved.value]; }

export function useReaderLibrary() {
  return {
    saved: readonly(saved), history: readonly(history), loved: readonly(loved), loaded: readonly(loaded),
    initializeReaderLibrary, isSaved, toggleSaved, removeSaved, itemsOf, allSaved,
    addHistory, allHistory, clearHistory, isLoved, setLoved, lovedIds,
  };
}
