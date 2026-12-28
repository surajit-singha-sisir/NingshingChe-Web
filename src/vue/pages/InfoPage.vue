<script setup lang="ts">
import { useMeta } from '../composables/useMeta';

const sections = [
  {
    title: 'পড়ুন',
    links: [
      { to: '/recent', label: 'সাম্প্রতিক লেখা' },
      { to: '/featured', label: 'ফিচার্ড' },
      { to: '/explore', label: 'এক্সপ্লোর' },
      { to: '/pdf', label: 'বই ও সাময়িকী' },
      { to: '/music', label: 'সঙ্গীত' },
      { to: '/videos', label: 'ভিডিও আর্কাইভ' },
      { to: '/gallery', label: 'ছবি ঘর' },
      { to: '/issues', label: 'বার্ষিক সংখ্যা' },
    ],
  },
  {
    title: 'কমিউনিটি',
    links: [
      { to: '/forum', label: 'ফোরাম' },
      { to: '/lekhok', label: 'লেখক' },
      { to: '/contributors', label: 'অবদানকারী' },
      { to: '/saved', label: 'সংরক্ষিত লেখা' },
      { to: '/about-us', label: 'আমাদের কথা' },
      { to: '/contact', label: 'যোগাযোগ' },
    ],
  },
  {
    title: 'পাঠকের অ্যাকাউন্ট',
    links: [
      { to: '/my-dashboard', label: 'ড্যাশবোর্ড' },
      { to: '/settings', label: 'সেটিংস' },
      { to: '/history', label: 'পঠনের ইতিহাস' },
      { to: '/privacy-policy', label: 'গোপনীয়তা নীতি' },
      { to: '/delete-account', label: 'অ্যাকাউন্ট মুছুন' },
    ],
  },
];

useMeta(() => ({
  title: 'তথ্য ও লিংক',
  description: 'নিংশিং চে-র লেখা, কমিউনিটি ও পাঠকের অ্যাকাউন্টের লিংক।',
  path: '/info',
}));
</script>

<template>
  <div class="nc-container-narrow nc-page">
    <header class="mb-6 border-b border-line pb-5">
      <p class="text-xs font-bold uppercase tracking-[0.2em] text-brand">নিংশিং চে</p>
      <h1 class="mt-2 text-3xl font-extrabold text-ink sm:text-4xl">তথ্য ও লিংক</h1>
      <p class="mt-2 text-muted">পড়া, কমিউনিটি এবং পাঠকের অ্যাকাউন্টের সব লিংক এক জায়গায়।</p>
    </header>

    <div class="grid gap-5 sm:grid-cols-2">
      <section v-for="section in sections" :key="section.title" class="rounded-2xl border border-line bg-surface p-5 shadow-card">
        <h2 class="text-xl font-bold text-ink">{{ section.title }}</h2>
        <ul class="mt-3 grid gap-1">
          <li v-for="link in section.links" :key="link.to">
            <router-link class="flex min-h-11 items-center justify-between gap-3 rounded-xl px-3 text-sm font-semibold text-ink2 transition hover:bg-soft hover:text-brand" :to="link.to">
              {{ link.label }}<i class="fa-solid fa-arrow-right text-xs text-muted" aria-hidden="true"></i>
            </router-link>
          </li>
        </ul>
        <p v-if="section.title === 'পাঠকের অ্যাকাউন্ট'" class="mt-3 border-t border-line pt-3 text-xs leading-6 text-muted">সংরক্ষণ, পঠনের ইতিহাস ও পছন্দের সেটিংস এই ব্রাউজারে রাখা হয়।</p>
      </section>
    </div>

    <div class="mt-6 flex flex-wrap gap-3">
      <router-link to="/about-us" class="nc-btn-secondary">আমাদের কথা</router-link>
      <router-link to="/contact" class="nc-btn-primary">যোগাযোগ করুন</router-link>
    </div>
  </div>
</template>
