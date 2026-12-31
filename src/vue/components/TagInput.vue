<script setup lang="ts">
import { computed, ref, watch } from 'vue';

const props = withDefaults(defineProps<{
  modelValue?: string[];
  suggestions?: { tag: string; count: number }[];
  disabled?: boolean;
}>(), {
  modelValue: () => [],
  suggestions: () => [],
  disabled: false,
});
const emit = defineEmits<{ 'update:modelValue': [tags: string[]] }>();

const values = ref<string[]>([...props.modelValue]);
const input = ref('');
watch(() => props.modelValue, (next) => { values.value = [...next]; });

function clean(tag: string): string {
  return tag.normalize('NFC').replace(/^#+/, '').replace(/\s+/g, ' ').trim().slice(0, 120);
}

function update(next: string[]): void {
  values.value = next;
  emit('update:modelValue', [...next]);
}

function addRaw(raw: string): void {
  const next = [...values.value];
  const seen = new Set(next.map((tag) => tag.toLocaleLowerCase()));
  for (const piece of raw.split(',')) {
    const tag = clean(piece);
    if (!tag) continue;
    const key = tag.toLocaleLowerCase();
    if (seen.has(key)) continue;
    if (next.length >= 30) break;
    next.push(tag);
    seen.add(key);
  }
  update(next);
}

function commit(): void {
  if (input.value.trim()) addRaw(input.value);
  input.value = '';
}

function onInput(event: Event): void {
  const target = event.target as HTMLInputElement;
  if (!target.value.includes(',')) {
    input.value = target.value;
    return;
  }
  const pieces = target.value.split(',');
  input.value = pieces.pop() || '';
  addRaw(pieces.join(','));
}

function onKeydown(event: KeyboardEvent): void {
  if (event.isComposing || props.disabled) return;
  if (['Enter', ','].includes(event.key) && input.value.trim()) {
    event.preventDefault();
    commit();
  } else if (event.key === 'Backspace' && !input.value && values.value.length) {
    event.preventDefault();
    update(values.value.slice(0, -1));
  }
}

function remove(index: number): void {
  update(values.value.filter((_, itemIndex) => itemIndex !== index));
}

const availableSuggestions = computed(() => {
  const selected = new Set(values.value.map((tag) => tag.toLocaleLowerCase()));
  return props.suggestions.filter((item) => item.tag && !selected.has(item.tag.toLocaleLowerCase()));
});

function applySuggestion(tag: string): void {
  addRaw(tag);
  input.value = '';
}
</script>

<template>
  <div class="grid gap-3">
    <div class="flex flex-wrap gap-2" aria-live="polite">
      <span v-for="(tag, index) in values" :key="tag" class="inline-flex max-w-full items-center gap-1 rounded-full bg-soft px-3 py-1 text-xs font-bold text-ink2">
        <span class="truncate">{{ tag }}</span>
        <button type="button" class="grid h-5 w-5 shrink-0 place-items-center rounded-full text-muted transition hover:bg-red-100 hover:text-red-700" :aria-label="`Remove ${tag}`" :disabled="disabled" @click="remove(index)">×</button>
      </span>
      <span v-if="!values.length" class="text-xs font-normal text-muted">No tags yet</span>
    </div>
    <input
      :value="input"
      type="text"
      class="w-full rounded-xl border border-line bg-background px-3 py-3 font-normal text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand"
      placeholder="Type a tag, then press Enter or comma"
      autocomplete="off"
      :disabled="disabled"
      aria-label="Add article tags"
      @input="onInput"
      @keydown="onKeydown"
      @blur="commit"
    />
    <p class="text-xs font-normal text-muted">Press Enter or comma to add. Backspace removes the last tag when the input is empty.</p>
    <div v-if="availableSuggestions.length" class="rounded-xl border border-line bg-background p-3">
      <p class="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Tags from published articles</p>
      <div class="flex max-h-40 flex-wrap gap-2 overflow-y-auto">
        <button
          v-for="suggestion in availableSuggestions"
          :key="suggestion.tag"
          type="button"
          class="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-line px-3 text-xs font-semibold text-ink2 transition hover:border-brand hover:text-brand"
          :disabled="disabled"
          @click="applySuggestion(suggestion.tag)"
        >{{ suggestion.tag }}<span class="text-[0.65rem] text-muted">{{ suggestion.count }}</span></button>
      </div>
    </div>
  </div>
</template>
