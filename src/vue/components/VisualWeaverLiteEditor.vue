<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { currentTheme, themePreference } from '../theme';
import type VisualWeaverLite from 'visual-weaver/lite';
import type { VisualWeaverLiteOptions } from 'visual-weaver/lite';
import 'visual-weaver/lite.css';
import '../../styles/visual-weaver.css';

type EditorConstructor = new (target: HTMLElement, options: VisualWeaverLiteOptions) => VisualWeaverLite;
type EditorTheme = 'light' | 'dark' | 'auto';

const props = withDefaults(defineProps<{
  modelValue?: string;
  height?: number | string;
  placeholder?: string;
  disabled?: boolean;
  label?: string;
}>(), {
  modelValue: '',
  height: 300,
  placeholder: 'Write the writer’s biography…',
  disabled: false,
  label: 'Writer biography rich-text editor',
});

const emit = defineEmits<{
  'update:modelValue': [html: string];
  change: [html: string, text: string];
  ready: [editor: VisualWeaverLite];
  loadError: [message: string];
}>();

const container = ref<HTMLElement | null>(null);
const loadError = ref('');
let editor: VisualWeaverLite | null = null;
let editorConstructor: EditorConstructor | null = null;
let disposed = false;
let themeObserver: MutationObserver | null = null;
let appliedTheme: EditorTheme | null = null;

function selectedTheme(): EditorTheme {
  return themePreference() === 'system' ? 'auto' : currentTheme();
}

function reportLoadError(cause: unknown): void {
  const message = cause instanceof Error ? cause.message : 'The rich-text editor could not be loaded.';
  loadError.value = message;
  emit('loadError', message);
}

function createEditor(value: string): void {
  const host = container.value;
  const Constructor = editorConstructor;
  if (!host || !Constructor || disposed) return;

  editor?.destroy();
  editor = null;
  const theme = selectedTheme();
  const options: VisualWeaverLiteOptions = {
    height: props.height,
    placeholder: props.placeholder,
    mode: 'top',
    theme,
    value,
    readonly: props.disabled,
    // Lite implements only its compact formatting preset; these tools are not
    // available in biographies and math is never initialized.
    disabledTools: ['image', 'video', 'table', 'math'],
    onChange: (html, text) => {
      emit('update:modelValue', html);
      emit('change', html, text);
    },
    onReady: (instance) => emit('ready', instance),
  };
  editor = new Constructor(host, options);
  appliedTheme = theme;
}

function syncTheme(): void {
  const theme = selectedTheme();
  if (!editor || theme === appliedTheme) return;
  const value = editor.getValue();
  try {
    createEditor(value);
  } catch (cause) {
    reportLoadError(cause);
  }
}

onMounted(async () => {
  try {
    // Construct only in the browser. The standalone Lite build has no math or
    // KaTeX dependency and provides the compact toolbar directly.
    const { default: Constructor } = await import('visual-weaver/lite');
    if (disposed || !container.value) return;
    editorConstructor = Constructor;
    createEditor(props.modelValue);
    themeObserver = new MutationObserver(syncTheme);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
  } catch (cause) {
    if (!disposed) reportLoadError(cause);
  }
});

watch(() => props.modelValue, (value) => {
  if (editor && value !== editor.getValue()) editor.setValue(value || '');
});
watch(() => props.disabled, () => {
  if (!editor) return;
  const value = editor.getValue();
  try {
    createEditor(value);
  } catch (cause) {
    reportLoadError(cause);
  }
});

onBeforeUnmount(() => {
  disposed = true;
  themeObserver?.disconnect();
  themeObserver = null;
  editor?.destroy();
  editor = null;
  appliedTheme = null;
});

defineExpose({
  getValue: () => editor?.getValue() ?? props.modelValue,
  setValue: (html: string) => editor?.setValue(html),
  focus: () => editor?.focus(),
  destroy: () => {
    editor?.destroy();
    editor = null;
    appliedTheme = null;
  },
});
</script>

<template>
  <div v-if="loadError" class="grid gap-2">
    <textarea
      :value="modelValue"
      rows="12"
      class="w-full rounded-xl border border-line bg-background px-4 py-3 font-mono text-sm leading-6 text-ink outline-none focus:border-brand"
      :aria-label="`${label} HTML source`"
      @input="emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)"
    ></textarea>
    <p class="text-xs text-red-600" role="alert">Visual Weaver Lite could not load: {{ loadError }} You can still edit the HTML source.</p>
  </div>
  <div v-else class="grid gap-2">
    <div ref="container" class="visual-weaver-studio-host writer-biography-lite-host" :aria-label="label"></div>
  </div>
</template>

<style scoped>
.writer-biography-lite-host {
  min-height: 300px;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 0.75rem;
  background: var(--surface);
  color: var(--ink);
}
</style>
