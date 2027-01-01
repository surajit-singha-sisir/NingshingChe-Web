<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue';

interface ComboboxOption {
  value: string;
  label: string;
  image?: string;
  count?: number;
}

const props = withDefaults(defineProps<{
  id?: string;
  modelValue?: string | string[];
  options?: ComboboxOption[];
  multiple?: boolean;
  allowCustom?: boolean;
  disabled?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  createEnabled?: boolean;
  createLabel?: string;
}>(), {
  id: undefined,
  modelValue: '',
  options: () => [],
  multiple: false,
  allowCustom: false,
  disabled: false,
  placeholder: 'Search…',
  ariaLabel: 'Select an option',
  createEnabled: false,
  createLabel: 'Create new',
});

const emit = defineEmits<{
  'update:modelValue': [value: string | string[]];
  create: [value: string];
}>();

const root = ref<HTMLElement | null>(null);
const input = ref<HTMLInputElement | null>(null);
const query = ref('');
const open = ref(false);
const focused = ref(false);
const activeIndex = ref(-1);
const listboxId = `combobox-options-${useId()}`;

const values = computed<string[]>(() => Array.isArray(props.modelValue) ? props.modelValue : []);
const singleValue = computed(() => typeof props.modelValue === 'string' ? props.modelValue : '');
const selectedOption = computed(() => props.options.find((option) => option.value === singleValue.value));
const selectedLabel = computed(() => selectedOption.value?.label ?? singleValue.value);
const inputValue = computed(() => (props.multiple || focused.value) ? query.value : selectedLabel.value);

const filteredOptions = computed(() => {
  const selected = new Set(values.value.map((value) => value.toLocaleLowerCase()));
  const needle = query.value.trim().toLocaleLowerCase();
  return props.options.filter((option) => {
    if (props.multiple && selected.has(option.value.toLocaleLowerCase())) return false;
    if (!needle) return true;
    return option.label.toLocaleLowerCase().includes(needle)
      || option.value.toLocaleLowerCase().includes(needle);
  });
});
const exactOption = computed(() => {
  const needle = query.value.trim().toLocaleLowerCase();
  if (!needle) return undefined;
  return props.options.find((option) => option.label.trim().toLocaleLowerCase() === needle
    || option.value.toLocaleLowerCase() === needle);
});
const createQuery = computed(() => query.value.trim());
const showCreateOption = computed(() => Boolean(
  props.createEnabled && !props.disabled && !props.multiple && !exactOption.value,
));
const canCreate = computed(() => Boolean(showCreateOption.value && createQuery.value));
const navigableCount = computed(() => filteredOptions.value.length + (canCreate.value ? 1 : 0));
const activeDescendant = computed(() => {
  if (!open.value || activeIndex.value < 0) return undefined;
  if (activeIndex.value < filteredOptions.value.length) return `${listboxId}-option-${activeIndex.value}`;
  if (canCreate.value && activeIndex.value === filteredOptions.value.length) return `${listboxId}-create`;
  return undefined;
});

watch(query, () => { activeIndex.value = -1; });
watch(() => props.options, () => { activeIndex.value = -1; });
watch(() => props.modelValue, () => {
  activeIndex.value = -1;
  if (!focused.value) query.value = '';
});

function update(value: string | string[]): void {
  emit('update:modelValue', value);
}

function isSelected(option: ComboboxOption): boolean {
  return props.multiple
    ? values.value.some((value) => value.toLocaleLowerCase() === option.value.toLocaleLowerCase())
    : singleValue.value === option.value;
}

function close(): void {
  open.value = false;
  focused.value = false;
  query.value = '';
  activeIndex.value = -1;
  input.value?.blur();
}

function selectOption(option: ComboboxOption): void {
  if (props.disabled) return;
  if (props.multiple) {
    const next = [...values.value];
    if (!next.some((value) => value.toLocaleLowerCase() === option.value.toLocaleLowerCase())) {
      next.push(option.value);
      update(next);
    }
    query.value = '';
    activeIndex.value = -1;
    open.value = true;
    input.value?.focus();
    return;
  }
  update(option.value);
  close();
}

function requestCreate(): void {
  if (!canCreate.value) return;
  const value = query.value.trim();
  if (!value) return;
  emit('create', value);
  close();
}

function clear(): void {
  if (props.disabled) return;
  update(props.multiple ? [] : '');
  close();
}

function remove(value: string): void {
  if (props.disabled) return;
  if (!props.multiple) {
    clear();
    return;
  }
  update(values.value.filter((item) => item !== value));
}

function clean(raw: string): string {
  return raw.normalize('NFC').replace(/^#+/, '').replace(/\s+/g, ' ').trim().slice(0, 120);
}

function addCustom(raw: string): void {
  if (!props.allowCustom || props.disabled) return;
  if (!props.multiple) {
    const value = clean(raw);
    if (value) update(value);
    close();
    return;
  }

  const next = [...values.value];
  const seen = new Set(next.map((value) => value.toLocaleLowerCase()));
  for (const piece of raw.split(',')) {
    const value = clean(piece);
    if (!value) continue;
    const key = value.toLocaleLowerCase();
    if (seen.has(key)) continue;
    if (next.length >= 30) break;
    next.push(value);
    seen.add(key);
  }
  if (next.length !== values.value.length) update(next);
  query.value = '';
  activeIndex.value = -1;
}

function onFocus(): void {
  if (props.disabled) return;
  focused.value = true;
  open.value = true;
  query.value = '';
  activeIndex.value = -1;
}

function onInput(event: Event): void {
  const target = event.target as HTMLInputElement;
  focused.value = true;
  open.value = true;
  activeIndex.value = -1;
  if (props.multiple && target.value.includes(',')) {
    const pieces = target.value.split(',');
    const remainder = pieces.pop() || '';
    addCustom(pieces.join(','));
    query.value = remainder;
    return;
  }
  query.value = target.value;
}

function onFocusOut(event: FocusEvent): void {
  const next = event.relatedTarget as Node | null;
  if (next && root.value?.contains(next)) return;
  if (props.allowCustom && props.multiple && query.value.trim()) addCustom(query.value);
  close();
}

function onKeydown(event: KeyboardEvent): void {
  if (event.isComposing || props.disabled) return;
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    open.value = true;
    const count = navigableCount.value;
    activeIndex.value = count ? (activeIndex.value < 0 ? 0 : (activeIndex.value + 1) % count) : -1;
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    open.value = true;
    const count = navigableCount.value;
    activeIndex.value = count ? (activeIndex.value < 0 ? count - 1 : (activeIndex.value - 1 + count) % count) : -1;
  } else if (event.key === 'Enter') {
    const hasQuery = Boolean(query.value.trim());
    const option = activeIndex.value >= 0 && activeIndex.value < filteredOptions.value.length
      ? filteredOptions.value[activeIndex.value]
      : activeIndex.value < 0
        ? exactOption.value || (hasQuery ? filteredOptions.value[0] : undefined)
        : undefined;
    if (open.value && canCreate.value && activeIndex.value === filteredOptions.value.length) {
      event.preventDefault();
      requestCreate();
    } else if (option && open.value) {
      event.preventDefault();
      selectOption(option);
    } else if (open.value && canCreate.value && hasQuery && !filteredOptions.value.length) {
      event.preventDefault();
      requestCreate();
    } else if (props.allowCustom && hasQuery) {
      event.preventDefault();
      addCustom(query.value);
    } else if (!props.multiple || hasQuery || activeIndex.value >= 0) {
      event.preventDefault();
    }
  } else if (event.key === 'Escape') {
    event.preventDefault();
    close();
  } else if (event.key === ',' && props.multiple) {
    event.preventDefault();
    if (query.value.trim()) addCustom(query.value);
  } else if (event.key === 'Backspace' && props.multiple && !query.value && values.value.length) {
    event.preventDefault();
    update(values.value.slice(0, -1));
  }
}
</script>

<template>
  <div ref="root" class="relative" @focusout="onFocusOut">
    <div v-if="multiple && values.length" class="mb-2 flex flex-wrap gap-2" aria-live="polite">
      <span v-for="value in values" :key="value" class="inline-flex max-w-full items-center gap-1 rounded-full bg-soft px-3 py-1 text-xs font-bold text-ink2">
        <span class="truncate">{{ value }}</span>
        <button type="button" class="grid h-5 w-5 shrink-0 place-items-center rounded-full text-muted transition hover:bg-red-100 hover:text-red-700" :aria-label="`Remove ${value}`" :disabled="disabled" @click="remove(value)">×</button>
      </span>
    </div>

    <div class="relative">
      <input
        :id="id"
        ref="input"
        :value="inputValue"
        type="text"
        role="combobox"
        :aria-label="ariaLabel"
        :aria-expanded="open"
        :aria-controls="listboxId"
        :aria-activedescendant="activeDescendant"
        aria-autocomplete="list"
        :placeholder="placeholder"
        :disabled="disabled"
        autocomplete="off"
        class="w-full rounded-xl border border-line bg-background px-3 py-3 pr-9 font-normal text-ink outline-none transition placeholder:text-muted focus:border-brand focus:ring-2 focus:ring-brand"
        @focus="onFocus"
        @input="onInput"
        @keydown="onKeydown"
      />
      <button
        v-if="!multiple && singleValue"
        type="button"
        class="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full text-muted transition hover:bg-soft hover:text-ink"
        aria-label="Clear selection"
        :disabled="disabled"
        @click="clear"
      >×</button>
      <i v-else class="fa-solid fa-chevron-down pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted" aria-hidden="true"></i>
    </div>

    <div v-if="open" :id="listboxId" role="listbox" :aria-multiselectable="multiple" class="absolute z-40 mt-2 max-h-60 w-full overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-lift">
      <button
        v-for="(option, index) in filteredOptions"
        :id="`${listboxId}-option-${index}`"
        :key="option.value || `empty-${index}`"
        type="button"
        role="option"
        :aria-selected="isSelected(option)"
        :disabled="disabled"
        class="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition focus:outline-none focus:ring-2 focus:ring-brand"
        :class="index === activeIndex ? 'bg-soft text-ink' : 'text-ink2 hover:bg-soft'"
        @mousedown.prevent
        @mouseenter="activeIndex = index"
        @click="selectOption(option)"
      >
        <img v-if="option.image" :src="option.image" alt="" class="h-7 w-7 shrink-0 rounded-full object-cover" referrerpolicy="no-referrer" />
        <span class="min-w-0 flex-1">
          <span class="block truncate">{{ option.label }}</span>
          <span v-if="option.count !== undefined" class="mt-0.5 block text-xs text-muted">{{ option.count }} articles</span>
        </span>
        <i v-if="isSelected(option)" class="fa-solid fa-check shrink-0 text-brand" aria-hidden="true"></i>
      </button>
      <button
        v-if="showCreateOption"
        :id="`${listboxId}-create`"
        type="button"
        role="option"
        :aria-selected="canCreate && activeIndex === filteredOptions.length"
        :disabled="!canCreate"
        class="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition focus:outline-none focus:ring-2 focus:ring-brand disabled:cursor-default disabled:opacity-70"
        :class="canCreate && activeIndex === filteredOptions.length ? 'bg-soft text-ink' : 'text-brand hover:bg-soft'"
        @mousedown.prevent
        @mouseenter="canCreate ? activeIndex = filteredOptions.length : undefined"
        @click="requestCreate"
      >
        <i class="fa-solid fa-plus shrink-0" aria-hidden="true"></i>
        <span class="min-w-0 flex-1">
          <span class="block truncate">{{ createLabel }}<template v-if="createQuery"> “{{ createQuery }}”</template></span>
          <span v-if="!createQuery" class="mt-0.5 block text-xs font-normal text-muted">Type a name first to create it.</span>
        </span>
      </button>
      <p v-if="!filteredOptions.length && !showCreateOption" class="px-3 py-2 text-xs text-muted">
        {{ allowCustom && query.trim() ? `Press Enter to add “${query.trim()}”` : 'No matching options' }}
      </p>
    </div>
  </div>
</template>
