import { readonly, ref } from 'vue';

export type ToastTone = 'success' | 'error' | 'info' | 'warning';
export interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}
export interface ToastOptions {
  tone?: ToastTone;
  /** Milliseconds; zero keeps the notification until it is dismissed. */
  duration?: number;
}

const toasts = ref<ToastItem[]>([]);
const timers = new Map<number, number>();
let sequence = 0;

export function dismissToast(id: number): void {
  const timer = timers.get(id);
  if (timer !== undefined && typeof window !== 'undefined') window.clearTimeout(timer);
  timers.delete(id);
  toasts.value = toasts.value.filter((item) => item.id !== id);
}

/** A small app-wide notification service shared by every Studio module. */
export function notifyToast(message: string, options: ToastOptions = {}): number {
  const clean = message.trim();
  // Notifications are browser feedback, never a reason to leak state through SSR.
  if (!clean || typeof window === 'undefined') return 0;
  if (toasts.value.length >= 5) dismissToast(toasts.value[0].id);
  const id = ++sequence;
  toasts.value.push({ id, message: clean, tone: options.tone ?? 'info' });
  const duration = options.duration ?? 4500;
  if (duration > 0) {
    const timer = window.setTimeout(() => dismissToast(id), duration);
    timers.set(id, timer);
  }
  return id;
}

export function useToast() {
  return {
    toasts: readonly(toasts),
    notify: notifyToast,
    dismiss: dismissToast,
  };
}
