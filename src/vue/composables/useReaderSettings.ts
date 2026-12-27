import { readonly, ref } from 'vue';

const fontScale = ref(1);
const autoPlay = ref(true);
const reduceMotion = ref(false);
const notifications = ref(true);
const language = ref<'bn' | 'en'>('bn');
const loaded = ref(false);
const KEY = 'nc.reader.settings.v1';

interface StoredSettings { fontScale?: number; autoPlay?: boolean; reduceMotion?: boolean; notifications?: boolean; language?: 'bn' | 'en' }
function browser(): boolean { return !import.meta.env.SSR && typeof window !== 'undefined'; }
function persist(): void {
  if (!browser()) return;
  try { localStorage.setItem(KEY, JSON.stringify({ fontScale: fontScale.value, autoPlay: autoPlay.value, reduceMotion: reduceMotion.value, notifications: notifications.value, language: language.value })); } catch { /* private mode */ }
}
function apply(): void {
  if (!browser()) return;
  document.documentElement.style.setProperty('--reader-font-scale', String(fontScale.value));
  document.documentElement.dataset.reduceMotion = String(reduceMotion.value);
}
export function initializeReaderSettings(): void {
  if (!browser() || loaded.value) return;
  loaded.value = true;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null') as StoredSettings | null;
    if (saved) {
      if (typeof saved.fontScale === 'number') fontScale.value = Math.min(1.4, Math.max(0.85, saved.fontScale));
      if (typeof saved.autoPlay === 'boolean') autoPlay.value = saved.autoPlay;
      if (typeof saved.reduceMotion === 'boolean') reduceMotion.value = saved.reduceMotion;
      if (typeof saved.notifications === 'boolean') notifications.value = saved.notifications;
      if (saved.language === 'bn' || saved.language === 'en') language.value = saved.language;
    }
  } catch { /* use defaults */ }
  apply();
}
export function setFontScale(value: number): void { fontScale.value = Math.min(1.4, Math.max(0.85, value)); apply(); persist(); }
export function setAutoPlay(value: boolean): void { autoPlay.value = value; persist(); }
export function setReduceMotion(value: boolean): void { reduceMotion.value = value; apply(); persist(); }
export function setNotifications(value: boolean): void { notifications.value = value; persist(); }
export function setReaderLanguage(value: 'bn' | 'en'): void { language.value = value; persist(); }

export function useReaderSettings() {
  return {
    fontScale: readonly(fontScale), autoPlay: readonly(autoPlay), reduceMotion: readonly(reduceMotion),
    notifications: readonly(notifications), language: readonly(language), loaded: readonly(loaded),
    setFontScale, setAutoPlay, setReduceMotion, setNotifications, setReaderLanguage,
  };
}
