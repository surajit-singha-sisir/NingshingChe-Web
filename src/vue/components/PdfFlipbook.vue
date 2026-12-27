<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';

const props = defineProps<{ src: string; title: string }>();
const bookRoot = ref<HTMLElement | null>(null);
const nativeReader = ref(false);
const message = ref('বই লোড হচ্ছে…');
let mounted = false;
let generation = 0;
let destroyViewer: (() => void) | undefined;

async function mountBook(): Promise<void> {
  const current = ++generation;
  destroyViewer?.();
  destroyViewer = undefined;
  bookRoot.value?.replaceChildren();
  nativeReader.value = false;
  if (!mounted || !props.src || !bookRoot.value) {
    message.value = '';
    return;
  }
  message.value = 'বই লোড হচ্ছে…';
  try {
    const { mountPdfViewer } = await import('../pdfViewer');
    if (current !== generation || !bookRoot.value || !props.src) return;
    const viewer = mountPdfViewer(bookRoot.value, props.src);
    destroyViewer = viewer.destroy;
    // pdflip renders its own loading indicator while the document is fetched.
    message.value = '';
    await viewer.ready;
  } catch {
    if (current === generation) message.value = '৩ডি বই লোড করা যায়নি। সাধারণ PDF রিডার ব্যবহার করুন।';
  }
}

function toggleNativeReader(): void {
  nativeReader.value = !nativeReader.value;
}

onMounted(() => {
  mounted = true;
  void mountBook();
});
watch(() => props.src, () => { if (mounted) void mountBook(); }, { flush: 'post' });
onBeforeUnmount(() => {
  mounted = false;
  generation += 1;
  destroyViewer?.();
});
</script>

<template>
  <div class="pdf-flipbook">
    <div v-show="!nativeReader" ref="bookRoot" class="pdf-flipbook__book" role="region" :aria-label="`${title} বইয়ের পাঠক`"></div>
    <p v-if="message && !nativeReader" class="pdf-flipbook__status" role="status">{{ message }}</p>
    <button type="button" class="pdf-flipbook__fallback" @click="toggleNativeReader">
      {{ nativeReader ? '৩ডি বই রিডার দেখুন' : 'সাধারণ PDF রিডারে দেখুন' }}
    </button>
    <div v-if="nativeReader" class="pdf-flipbook__native">
      <iframe :src="`${src}#view=FitH`" :title="title" loading="lazy"></iframe>
    </div>
  </div>
</template>

<style scoped>
.pdf-flipbook {
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: var(--radius-lg, 14px);
  background: var(--surface);
}
.pdf-flipbook__book {
  width: 100%;
  min-height: 320px;
}
.pdf-flipbook__status {
  padding: 2rem;
  text-align: center;
  color: var(--muted);
}
.pdf-flipbook__fallback {
  display: block;
  margin: 0.85rem auto;
  padding: 0.5rem 1rem;
  color: var(--link);
  font-size: 0.875rem;
  text-decoration: underline;
}
.pdf-flipbook__native iframe {
  display: block;
  width: 100%;
  height: 70vh;
  min-height: 480px;
  border: 0;
}
@media (max-width: 639px) {
  .pdf-flipbook__book { min-height: 240px; }
  .pdf-flipbook__native iframe { height: 65vh; min-height: 360px; }
}
</style>
