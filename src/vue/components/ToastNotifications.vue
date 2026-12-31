<script setup lang="ts">
import type { ToastItem } from '../composables/useToast';

defineProps<{ toasts: ToastItem[] }>();
const emit = defineEmits<{ dismiss: [id: number] }>();

function icon(tone: ToastItem['tone']): string {
  if (tone === 'success') return 'fa-circle-check';
  if (tone === 'error') return 'fa-circle-exclamation';
  if (tone === 'warning') return 'fa-triangle-exclamation';
  return 'fa-circle-info';
}
</script>

<template>
  <div v-if="toasts.length" class="pointer-events-none fixed inset-x-4 bottom-4 z-[500] flex flex-col items-end gap-2 sm:left-auto sm:w-full sm:max-w-md" aria-label="Notifications">
    <div
      v-for="item in toasts"
      :key="item.id"
      class="pointer-events-auto flex w-full items-start gap-3 rounded-2xl border px-4 py-3 shadow-2xl backdrop-blur"
      :class="item.tone === 'error' ? 'border-red-200 bg-red-50 text-red-800' : item.tone === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : item.tone === 'warning' ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-line bg-surface text-ink'"
      :role="item.tone === 'error' ? 'alert' : 'status'"
      aria-live="polite"
      aria-atomic="true"
    >
      <i :class="['fa-solid', icon(item.tone), 'mt-0.5 shrink-0']" aria-hidden="true"></i>
      <p class="min-w-0 flex-1 text-sm font-semibold leading-5">{{ item.message }}</p>
      <button type="button" class="grid h-7 w-7 shrink-0 place-items-center rounded-lg transition hover:bg-black/5" :aria-label="`Dismiss notification: ${item.message}`" @click="emit('dismiss', item.id)">
        <i class="fa-solid fa-xmark" aria-hidden="true"></i>
      </button>
    </div>
  </div>
</template>
