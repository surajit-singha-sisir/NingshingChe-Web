<script setup lang="ts">
withDefaults(defineProps<{ disabled?: boolean; label?: string }>(), {
  disabled: false,
  label: 'Google দিয়ে চালিয়ে যান',
});
const emit = defineEmits<{ click: [] }>();
</script>

<template>
  <button
    type="button"
    class="inline-flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink transition hover:border-brand hover:bg-soft disabled:cursor-not-allowed disabled:opacity-60"
    :disabled="disabled"
    @click="emit('click')"
  >
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none">
      <path d="M21.6 12.23c0-.68-.06-1.36-.18-2.02H12v3.83h5.38a4.6 4.6 0 0 1-2 3.02v2.48h3.24c1.9-1.75 2.98-4.32 2.98-7.31Z" fill="#4285F4" />
      <path d="M12 22c2.7 0 4.97-.9 6.62-2.43l-3.24-2.48c-.9.6-2.05.96-3.38.96-2.61 0-4.82-1.76-5.61-4.13H3.04v2.56A10 10 0 0 0 12 22Z" fill="#34A853" />
      <path d="M6.39 13.92A6 6 0 0 1 6.07 12c0-.67.12-1.32.31-1.92V7.52H3.04A10 10 0 0 0 2 12c0 1.61.39 3.14 1.04 4.48l3.35-2.56Z" fill="#FBBC05" />
      <path d="M12 5.95c1.47 0 2.79.5 3.82 1.5l2.87-2.87A9.62 9.62 0 0 0 12 2a10 10 0 0 0-8.96 5.52l3.35 2.56C7.18 7.7 9.39 5.95 12 5.95Z" fill="#EA4335" />
    </svg>
    <span>{{ label }}</span>
  </button>
</template>
