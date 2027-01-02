<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { StudioMusicOption } from '../../types';

interface MenuItem {
  option: StudioMusicOption;
  create: boolean;
}

const props = withDefaults(defineProps<{
  modelValue: string;
  options: StudioMusicOption[];
  label: string;
  placeholder?: string;
  createLabel?: string;
  disabled?: boolean;
}>(), {
  placeholder: 'Type or select…',
  createLabel: 'Add as new',
  disabled: false,
});

const emit = defineEmits<{
  'update:modelValue': [value: string];
  select: [option: StudioMusicOption];
  create: [option: StudioMusicOption];
  input: [value: string];
}>();

const query = ref(props.modelValue);
const menuOpen = ref(false);
const activeIndex = ref(-1);
let blurTimer: ReturnType<typeof setTimeout> | undefined;

const inputId = `music-combo-${props.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

watch(() => props.modelValue, (value) => {
  if (value !== query.value) query.value = value;
});

const exactOption = computed(() => {
  const needle = query.value.trim().toLocaleLowerCase();
  if (!needle) return undefined;
  return props.options.find((option) => option.value.trim().toLocaleLowerCase() === needle);
});

const filteredOptions = computed(() => {
  const needle = query.value.trim().toLocaleLowerCase();
  if (!needle) return props.options;
  return props.options.filter((option) =>
    option.value.toLocaleLowerCase().includes(needle)
    || option.bnValue.toLocaleLowerCase().includes(needle));
});

const canCreate = computed(() => Boolean(query.value.trim()) && !exactOption.value);
const createOption = computed<StudioMusicOption>(() => ({
  value: query.value.trim(),
  bnValue: '',
  image: '',
  description: '',
  isNew: true,
}));
const menuItems = computed<MenuItem[]>(() => [
  ...filteredOptions.value.map((option) => ({ option, create: false })),
  ...(canCreate.value ? [{ option: createOption.value, create: true }] : []),
]);
const menuVisible = computed(() => menuOpen.value && menuItems.value.length > 0);

function choose(item: MenuItem): void {
  query.value = item.option.value;
  emit('update:modelValue', item.option.value);
  emit('select', item.option);
  if (item.create) emit('create', item.option);
  menuOpen.value = false;
  activeIndex.value = -1;
}

function onInput(event: Event): void {
  const value = (event.target as HTMLInputElement).value;
  query.value = value;
  emit('update:modelValue', value);
  emit('input', value);
  menuOpen.value = true;
  activeIndex.value = -1;
}

function onFocus(): void {
  if (blurTimer) clearTimeout(blurTimer);
  menuOpen.value = true;
}

function onBlur(): void {
  blurTimer = setTimeout(() => {
    menuOpen.value = false;
    activeIndex.value = -1;
  }, 150);
}

function onKeydown(event: KeyboardEvent): void {
  const items = menuItems.value;
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    menuOpen.value = true;
    activeIndex.value = Math.min(activeIndex.value + 1, items.length - 1);
    return;
  }
  if (event.key === 'ArrowUp') {
    event.preventDefault();
    menuOpen.value = true;
    activeIndex.value = Math.max(activeIndex.value - 1, 0);
    return;
  }
  if (event.key === 'Escape') {
    menuOpen.value = false;
    activeIndex.value = -1;
    return;
  }
  if (event.key !== 'Enter') return;
  const active = items[activeIndex.value];
  if (active) {
    event.preventDefault();
    choose(active);
  } else if (canCreate.value) {
    event.preventDefault();
    choose(items[items.length - 1]);
  } else if (exactOption.value) {
    event.preventDefault();
    choose({ option: exactOption.value, create: false });
  }
}
</script>

<template>
  <div class="relative">
    <label :for="inputId" class="grid gap-2 text-sm font-bold text-ink">{{ label }}</label>
    <div class="relative">
      <input
        :id="inputId"
        :value="query"
        type="text"
        role="combobox"
        aria-autocomplete="list"
        :aria-expanded="menuVisible"
        :aria-controls="`${inputId}-listbox`"
        :aria-activedescendant="activeIndex >= 0 ? `${inputId}-option-${activeIndex}` : undefined"
        autocomplete="off"
        :placeholder="placeholder"
        :disabled="disabled"
        class="min-h-11 w-full rounded-xl border border-line bg-background px-3 py-2 pr-9 font-normal text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20 disabled:opacity-60"
        @input="onInput"
        @focus="onFocus"
        @blur="onBlur"
        @keydown="onKeydown"
      />
      <i class="fa-solid fa-chevron-down pointer-events-none absolute right-3 top-3.5 text-xs text-muted" aria-hidden="true"></i>
    </div>
    <div
      v-if="menuVisible"
      :id="`${inputId}-listbox`"
      role="listbox"
      class="absolute left-0 right-0 z-50 mt-1 max-h-64 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-xl"
    >
      <button
        v-for="(item, index) in menuItems"
        :id="`${inputId}-option-${index}`"
        :key="`${item.create ? 'new' : 'saved'}-${item.option.value}`"
        type="button"
        role="option"
        :aria-selected="index === activeIndex"
        class="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition hover:bg-soft focus:bg-soft focus:outline-none"
        :class="index === activeIndex ? 'bg-soft text-brand' : 'text-ink'"
        @mousedown.prevent
        @click="choose(item)"
        @mouseenter="activeIndex = index"
      >
        <img
          v-if="item.option.image"
          :src="item.option.image"
          alt=""
          referrerpolicy="no-referrer"
          class="h-9 w-9 shrink-0 rounded-lg border border-line bg-soft object-cover"
        />
        <span v-else class="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-soft text-muted"><i class="fa-solid" :class="item.create ? 'fa-plus' : 'fa-music'" aria-hidden="true"></i></span>
        <span class="min-w-0 flex-1">
          <span v-if="item.create" class="block font-bold text-brand">{{ createLabel }} {{ label }}: “{{ item.option.value }}”</span>
          <span v-else class="block truncate font-semibold">{{ item.option.value }}</span>
          <span v-if="item.option.bnValue" class="block truncate text-xs font-normal text-muted">{{ item.option.bnValue }}</span>
        </span>
        <i v-if="!item.create" class="fa-solid fa-check text-xs text-brand opacity-0" aria-hidden="true"></i>
      </button>
    </div>
  </div>
</template>
