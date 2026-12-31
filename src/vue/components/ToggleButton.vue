<script setup lang="ts">
withDefaults(defineProps<{
  modelValue: string;
  options: { value: string; label: string }[];
  disabled?: boolean;
  ariaLabel?: string;
}>(), {
  disabled: false,
  ariaLabel: 'Toggle option',
});

const emit = defineEmits<{ 'update:modelValue': [value: string] }>();

function select(value: string): void {
  emit('update:modelValue', value);
}
</script>

<template>
  <div class="inline-flex w-full rounded-xl border border-line bg-soft p-1" role="group" :aria-label="ariaLabel">
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      class="min-h-10 flex-1 rounded-lg px-3 text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-brand disabled:cursor-not-allowed disabled:opacity-60"
      :class="modelValue === option.value ? 'bg-brand text-accentink shadow-sm' : 'text-muted hover:text-ink'"
      :aria-pressed="modelValue === option.value"
      :disabled="disabled"
      @click="select(option.value)"
    >{{ option.label }}</button>
  </div>
</template>
