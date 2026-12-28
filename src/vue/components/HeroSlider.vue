<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import Swiper from 'swiper';
import { A11y, Autoplay, EffectFade, Keyboard, Navigation, Pagination } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/effect-fade';
import 'swiper/css/pagination';
import { img } from '../../utils';
import type { Article } from '../types';

const props = defineProps<{ slides: Article[] }>();
const host = ref<HTMLElement | null>(null);
const prev = ref<HTMLElement | null>(null);
const next = ref<HTMLElement | null>(null);
let instance: Swiper | null = null;

onMounted(() => {
  if (!host.value || !props.slides.length) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  instance = new Swiper(host.value, {
    modules: [A11y, Autoplay, EffectFade, Keyboard, Navigation, Pagination],
    effect: 'fade',
    fadeEffect: { crossFade: true },
    loop: props.slides.length > 1,
    speed: reduced ? 0 : 650,
    autoplay: reduced ? false : { delay: 6500, disableOnInteraction: false, pauseOnMouseEnter: true },
    keyboard: { enabled: true, onlyInViewport: true },
    navigation: { prevEl: prev.value, nextEl: next.value },
    pagination: { el: '.hero-pagination', clickable: true },
    a11y: { prevSlideMessage: 'আগের', nextSlideMessage: 'পরের' },
  });
});

onBeforeUnmount(() => { instance?.destroy(true, true); instance = null; });
</script>

<template>
  <section class="relative overflow-hidden rounded-2xl bg-surface shadow-lift sm:rounded-3xl" aria-roledescription="carousel" aria-label="নির্বাচিত লেখা">
    <div ref="host" class="swiper aspect-[4/5] w-full sm:aspect-[16/9] lg:aspect-[2/1]">
      <div class="swiper-wrapper">
        <div v-for="(slide, index) in slides" :key="slide.id" class="swiper-slide relative">
          <img v-if="slide.image" class="absolute inset-0 h-full w-full object-cover" :src="img(slide.image, 1400)" :alt="slide.title" :loading="index === 0 ? 'eager' : 'lazy'" :fetchpriority="index === 0 ? 'high' : 'auto'" decoding="async" />
          <div class="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/5" aria-hidden="true"></div>
          <div class="absolute inset-x-0 bottom-0 z-10 flex flex-col items-start gap-3 p-5 pb-20 text-white sm:p-8 sm:pb-20 lg:p-10 lg:pb-20">
            <router-link v-if="slide.category" class="w-fit rounded-full border border-white/30 bg-white/20 px-3 py-1 text-xs font-semibold text-white backdrop-blur transition hover:bg-white hover:text-black" :to="`/category/${encodeURIComponent(slide.category)}`">{{ slide.category }}</router-link>
            <h2 class="max-w-3xl text-2xl font-bold leading-snug sm:text-3xl lg:text-4xl"><router-link class="transition hover:underline hover:underline-offset-4" :to="slide.path">{{ slide.title }}</router-link></h2>
            <p class="line-clamp-2 max-w-2xl text-sm text-white/85 sm:text-base">{{ slide.excerpt }}</p>
            <div class="mt-1 flex flex-wrap items-center gap-3">
              <router-link class="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-saffron" :to="slide.path">পড়ুন <i class="fa-solid fa-arrow-right text-xs" aria-hidden="true"></i></router-link>
              <span class="text-xs text-white/80"><router-link v-if="slide.author" class="transition hover:underline" :to="`/author/${encodeURIComponent(slide.author)}`">{{ slide.author }}</router-link><span v-else>নিংশিং চে</span> · {{ slide.date }}</span>
            </div>
          </div>
        </div>
      </div>
      <div class="hero-pagination swiper-pagination absolute inset-x-0 bottom-5 z-20"></div>
    </div>
    <div class="absolute right-4 top-4 z-20 flex gap-2">
      <button ref="prev" type="button" class="grid h-10 w-10 place-items-center rounded-full border border-white/40 bg-black/30 text-white backdrop-blur transition hover:bg-white hover:text-black" aria-label="আগের স্লাইড"><i class="fa-solid fa-chevron-left" aria-hidden="true"></i></button>
      <button ref="next" type="button" class="grid h-10 w-10 place-items-center rounded-full border border-white/40 bg-black/30 text-white backdrop-blur transition hover:bg-white hover:text-black" aria-label="পরের স্লাইড"><i class="fa-solid fa-chevron-right" aria-hidden="true"></i></button>
    </div>
  </section>
</template>
