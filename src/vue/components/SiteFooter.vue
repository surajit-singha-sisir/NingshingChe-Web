<script setup lang="ts">
const readerLinks = [
  { to: '/recent', label: 'সাম্প্রতিক লেখা' },
  { to: '/featured', label: 'ফিচার্ড' },
  { to: '/explore', label: 'এক্সপ্লোর' },
  { to: '/pdf', label: 'বই ও সাময়িকী' },
  { to: '/music', label: 'সঙ্গীত' },
  { to: '/videos', label: 'ভিডিও আর্কাইভ' },
];
const communityLinks = [
  { to: '/forum', label: 'ফোরাম' },
  { to: '/lekhok', label: 'লেখক' },
  { to: '/contributors', label: 'অবদানকারী' },
  { to: '/saved', label: 'সংরক্ষিত' },
  { to: '/about-us', label: 'আমাদের কথা' },
  { to: '/contact', label: 'যোগাযোগ' },
];
</script>

<template>
  <footer class="mt-12 bg-[#171b3f] text-[#d9def5]">
    <div class="nc-container grid gap-8 py-10 sm:grid-cols-2 lg:grid-cols-4">
      <div>
        <router-link class="flex items-center gap-3 text-white" to="/">
          <img class="h-11 w-11 rounded-full bg-white object-contain p-0.5" src="https://surajit-singha-sisir.github.io/NingshingCheNew/NingshingChe-Logo.png" alt="" width="44" height="44" loading="lazy" />
          <span><span class="block text-xl font-extrabold">নিংশিং চে</span><span class="block text-xs text-[#b9c2eb]">বিষ্ণুপ্রিয়া মণিপুরি তথ্যকোষ</span></span>
        </router-link>
        <p class="mt-4 max-w-sm text-sm leading-7">ইমার ঠারে সাহিত্য, সংস্কৃতি আর ইতিহাসকে এক জায়গায় জড়ো করার চেষ্টা — লেখা, বই, সঙ্গীত আর আলোচনার জন্য।</p>
      </div>
      <div>
        <h2 class="mb-4 border-b border-white/10 pb-2 text-lg font-bold text-white">পড়ুন</h2>
        <ul class="grid gap-1"><li v-for="link in readerLinks" :key="link.to"><router-link class="inline-flex min-h-9 items-center text-sm transition hover:text-white" :to="link.to">{{ link.label }}</router-link></li></ul>
      </div>
      <div>
        <h2 class="mb-4 border-b border-white/10 pb-2 text-lg font-bold text-white">কমিউনিটি</h2>
        <ul class="grid gap-1"><li v-for="link in communityLinks" :key="link.to"><router-link class="inline-flex min-h-9 items-center text-sm transition hover:text-white" :to="link.to">{{ link.label }}</router-link></li></ul>
      </div>
      <div>
        <h2 class="mb-4 border-b border-white/10 pb-2 text-lg font-bold text-white">পাঠকের অ্যাকাউন্ট</h2>
        <p class="text-sm leading-7">সংরক্ষণ, পঠনের ইতিহাস ও পছন্দের সেটিংস এই ব্রাউজারে রাখা হয়।</p>
        <div class="mt-4 flex flex-wrap gap-2">
          <router-link class="inline-flex min-h-10 items-center rounded-full bg-white px-4 py-2 text-sm font-semibold text-[#29348f] transition hover:bg-[#e9edfb]" to="/my-dashboard">ড্যাশবোর্ড</router-link>
          <router-link class="inline-flex min-h-10 items-center rounded-full border border-white/25 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/10" to="/settings">সেটিংস</router-link>
        </div>
      </div>
    </div>
    <div class="border-t border-white/10 py-4 text-center text-sm"><div class="nc-container"><p>© {{ new Date().getFullYear() }} নিংশিং চে · সর্বস্বত্ব সংরক্ষিত</p></div></div>
  </footer>
</template>
