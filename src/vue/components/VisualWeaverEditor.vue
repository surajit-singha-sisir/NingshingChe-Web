<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { currentTheme, themePreference } from '../theme';
import type VisualWeaver from 'visual-weaver';
import type { VisualWeaverOptions } from 'visual-weaver';
import 'visual-weaver/style.css';
import '../../styles/visual-weaver.css';

const props = withDefaults(defineProps<{
  modelValue?: string;
  height?: number | string;
  placeholder?: string;
  disabled?: boolean;
  onImageUpload?: (file: File) => Promise<string>;
}>(), {
  modelValue: '',
  height: 480,
  placeholder: 'Start writing your article…',
  disabled: false,
});

const emit = defineEmits<{
  'update:modelValue': [html: string];
  change: [html: string, text: string];
  ready: [editor: VisualWeaver];
  loadError: [message: string];
}>();

const container = ref<HTMLElement | null>(null);
const loadError = ref('');
let editor: VisualWeaver | null = null;
let disposed = false;
let themeObserver: MutationObserver | null = null;

function selectedTheme(): 'light' | 'dark' | 'auto' {
  return themePreference() === 'system' ? 'auto' : currentTheme();
}

function syncTheme(): void {
  editor?.setOptions({ theme: selectedTheme() });
}

onMounted(async () => {
  try {
    // Construct only in the browser. Importing the package during SSR is safe,
    // but a contenteditable editor requires a real DOM.
    const [{ default: VisualWeaverConstructor }, { default: katex }] = await Promise.all([
      import('visual-weaver'),
      import('katex'),
    ]);
    if (disposed || !container.value) return;
    const options: VisualWeaverOptions = {
      height: props.height,
      placeholder: props.placeholder,
      mode: 'both',
      theme: selectedTheme(),
      value: props.modelValue,
      readonly: props.disabled,
      // Visual Weaver math is opt-in. KaTeX renders the live preview to
      // native MathML; no KaTeX stylesheet is needed for the saved formula.
      math: true,
      mathRenderer: katex.renderToString,
      disabledTools: props.onImageUpload ? [] : ['image'],
      onChange: (html, text) => {
        emit('update:modelValue', html);
        emit('change', html, text);
      },
      onReady: (instance) => emit('ready', instance as VisualWeaver),
    };
    if (props.onImageUpload) {
      options.onImageUpload = (file) => props.onImageUpload!(file);
    }
    editor = new VisualWeaverConstructor(container.value, options);
    syncTheme();
    themeObserver = new MutationObserver(syncTheme);
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : 'The rich-text editor could not be loaded.';
    loadError.value = message;
    emit('loadError', message);
  }
});

watch(() => props.modelValue, (value) => {
  if (editor && value !== editor.getValue()) editor.setValue(value || '');
});
watch(() => props.disabled, (value) => editor?.setReadonly(value));

onBeforeUnmount(() => {
  disposed = true;
  themeObserver?.disconnect();
  themeObserver = null;
  editor?.destroy();
  editor = null;
});

defineExpose({
  getValue: () => editor?.getValue() ?? props.modelValue,
  setValue: (html: string) => editor?.setValue(html),
  focus: () => editor?.focus(),
  destroy: () => editor?.destroy(),
});
</script>

<template>
  <div v-if="loadError" class="grid gap-2">
    <textarea
      :value="modelValue"
      rows="16"
      class="w-full rounded-xl border border-line bg-background px-4 py-3 font-mono text-sm leading-6 text-ink outline-none focus:border-brand"
      aria-label="Article HTML source"
      @input="emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)"
    ></textarea>
    <p class="text-xs text-red-600" role="alert">Visual Weaver could not load: {{ loadError }} You can still edit the HTML source.</p>
  </div>
  <div v-else ref="container" class="visual-weaver-studio-host" aria-label="Article rich-text editor"></div>
</template>

<style scoped>
.visual-weaver-studio-host {
  min-height: 480px;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 0.75rem;
  background: var(--surface);
  color: var(--ink);
}
</style>
