<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, onUpdated, ref } from 'vue';
import Swiper from 'swiper';
import { A11y, Keyboard, Navigation } from 'swiper/modules';
import 'swiper/css';

const props = withDefaults(defineProps<{
  items?: unknown[];
  label: string;
  maxSlides?: number;
  spaceBetween?: number;
}>(), {
  items: () => [],
  maxSlides: 5,
  spaceBetween: 12,
});

const host = ref<HTMLElement | null>(null);
const previous = ref<HTMLButtonElement | null>(null);
const nextButton = ref<HTMLButtonElement | null>(null);
let instance: Swiper | null = null;

function initialize(): void {
  if (!host.value || !props.items.length) return;
  if (instance) { instance.update(); return; }
  const maxSlides = Math.max(1, props.maxSlides);
  instance = new Swiper(host.value, {
    modules: [A11y, Keyboard, Navigation],
    slidesPerView: Math.min(1.15, maxSlides),
    spaceBetween: props.spaceBetween,
    breakpoints: {
      480: { slidesPerView: Math.min(2.2, maxSlides), spaceBetween: props.spaceBetween },
      768: { slidesPerView: Math.min(3, maxSlides), spaceBetween: props.spaceBetween },
      1024: { slidesPerView: Math.min(4, maxSlides), spaceBetween: props.spaceBetween },
      1280: { slidesPerView: maxSlides, spaceBetween: props.spaceBetween },
    },
    navigation: { prevEl: previous.value, nextEl: nextButton.value },
    keyboard: { enabled: true, onlyInViewport: true },
    a11y: { prevSlideMessage: 'আগের', nextSlideMessage: 'পরের' },
    grabCursor: true,
    speed: 300,
    watchOverflow: true,
  });
}

onMounted(() => { void nextTick(initialize); });
onUpdated(() => { instance?.update(); });
onBeforeUnmount(() => { instance?.destroy(true, true); instance = null; });
</script>

<template>
  <div class="relative">
    <div ref="host" class="swiper inline-carousel w-full" :aria-label="label" aria-roledescription="carousel" tabindex="0">
      <div class="swiper-wrapper"><slot /></div>
    </div>
    <div v-if="items.length > 1" class="mt-3 flex justify-end gap-2">
      <button ref="previous" type="button" class="grid h-9 w-9 place-items-center rounded-full border border-line bg-surface text-ink transition hover:border-brand hover:text-brand" aria-label="আগের"><i class="fa-solid fa-chevron-left" aria-hidden="true"></i></button>
      <button ref="nextButton" type="button" class="grid h-9 w-9 place-items-center rounded-full border border-line bg-surface text-ink transition hover:border-brand hover:text-brand" aria-label="পরের"><i class="fa-solid fa-chevron-right" aria-hidden="true"></i></button>
    </div>
  </div>
</template>
