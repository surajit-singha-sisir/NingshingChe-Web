<script setup lang="ts">
const links = [
  { to: '/about-us', label: 'আমাদের কথা' },
  { to: '/contact', label: 'যোগাযোগ' },
  { to: '/social-activities', label: 'সামাজিক কার্যকলাপ' },
  { to: '/blog_submission', label: 'লেখা জমা দিন' },
  { to: '/privacy-policy', label: 'গোপনীয়তা নীতি' },
  { to: '/delete-account', label: 'অ্যাকাউন্ট মুছুন' },
];
</script>

<template>
  <footer class="mt-12 bg-[#1c0a0d] text-[#d9c4b3]">
    <div class="nc-container grid gap-8 py-10 sm:grid-cols-2 lg:grid-cols-4">
      <div>
        <router-link class="flex items-center gap-3 text-white" to="/">
          <img class="h-11 w-11 rounded-full bg-white object-contain p-0.5" src="https://surajit-singha-sisir.github.io/NingshingCheNew/NingshingChe-Logo.png" alt="" width="44" height="44" loading="lazy" />
          <span>
            <span class="block text-xl font-extrabold">নিংশিং চে</span>
            <span class="block text-xs text-[#d9c4ad]">বিষ্ণুপ্রিয়া মণিপুরি তথ্যকোষ</span>
          </span>
        </router-link>
        <p class="mt-4 max-w-sm text-sm leading-7">ইমার ঠারে সাহিত্য, সংস্কৃতি আর ইতিহাসকে এক জায়গায় জড়ো করার চেষ্টা — লেখা, বই, সঙ্গীত আর আলোচনার জন্য।</p>
      </div>

      <div>
        <h2 class="mb-4 border-b border-white/10 pb-2 text-lg font-bold text-white">দ্রুত লিংক</h2>
        <ul class="grid gap-1">
          <li v-for="link in links" :key="link.to"><router-link class="inline-flex min-h-9 items-center text-sm transition hover:text-gold" :to="link.to">{{ link.label }}</router-link></li>
        </ul>
      </div>

      <div>
        <h2 class="mb-4 border-b border-white/10 pb-2 text-lg font-bold text-white">আমাদের অনুসরণ করুন</h2>
        <ul class="grid gap-1">
          <li><a class="inline-flex min-h-9 items-center gap-2 text-sm transition hover:text-gold" href="https://facebook.com" target="_blank" rel="noopener noreferrer"><i class="fa-brands fa-facebook" aria-hidden="true"></i> ফেসবুক</a></li>
          <li><a class="inline-flex min-h-9 items-center gap-2 text-sm transition hover:text-gold" href="https://youtube.com" target="_blank" rel="noopener noreferrer"><i class="fa-brands fa-youtube" aria-hidden="true"></i> ইউটিউব</a></li>
          <li><a class="inline-flex min-h-9 items-center gap-2 text-sm transition hover:text-gold" href="https://wa.me/" target="_blank" rel="noopener noreferrer"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i> হোয়াটসঅ্যাপ</a></li>
        </ul>
      </div>

      <div>
        <h2 class="mb-4 border-b border-white/10 pb-2 text-lg font-bold text-white">অ্যাপ</h2>
        <p class="text-sm leading-7">অ্যান্ড্রয়েড অ্যাপে পড়ুন, অফলাইনেও।</p>
        <a class="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-gold px-5 py-2.5 text-sm font-semibold text-[#2a1505] transition hover:bg-[#f6c56d]" href="https://play.google.com/store" target="_blank" rel="noopener noreferrer">
          <i class="fa-brands fa-google-play" aria-hidden="true"></i> Play Store
        </a>
      </div>
    </div>

    <div class="border-t border-white/10 py-4 text-center text-sm">
      <div class="nc-container"><p>© {{ new Date().getFullYear() }} নিংশিং চে · সর্বস্বত্ব সংরক্ষিত</p></div>
    </div>
  </footer>
</template>
