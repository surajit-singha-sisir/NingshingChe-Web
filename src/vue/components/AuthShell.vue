<script setup lang="ts">
defineProps<{ title: string; subtitle: string }>();
</script>

<template>
  <section class="font-dashboard nc-container py-8 sm:py-12 lg:py-16">
    <div class="mx-auto grid w-full max-w-5xl overflow-hidden rounded-3xl border border-line bg-surface shadow-lift lg:grid-cols-[0.82fr_1.18fr]">
      <aside class="flex flex-col gap-5 bg-[#2b0d14] p-6 text-[#f7e7d4] sm:p-8 lg:p-10">
        <router-link to="/" class="flex w-fit items-center gap-3">
          <img class="h-12 w-12 rounded-full bg-white object-contain p-1" src="https://surajit-singha-sisir.github.io/NingshingCheNew/NingshingChe-Logo.png" alt="" width="48" height="48" />
          <span class="text-xl font-extrabold text-white">নিংশিং চে</span>
        </router-link>
        <div class="hidden lg:block">
          <p class="text-sm leading-7 text-[#e7cdb8]">আপনার অ্যাকাউন্ট দিয়ে মন্তব্য করুন, লেখা জমা দিন এবং কমিউনিটির সঙ্গে যুক্ত থাকুন।</p>
          <ul class="mt-6 grid gap-3 text-sm">
            <li class="flex items-center gap-2"><i class="fa-solid fa-check text-gold" aria-hidden="true"></i> নিরাপদ ইমেইল বা Google লগইন</li>
            <li class="flex items-center gap-2"><i class="fa-solid fa-check text-gold" aria-hidden="true"></i> নিজের প্রোফাইল নিয়ন্ত্রণ</li>
            <li class="flex items-center gap-2"><i class="fa-solid fa-check text-gold" aria-hidden="true"></i> যেকোনো ডিভাইসে সেশন</li>
          </ul>
        </div>
        <p class="mt-auto hidden text-xs leading-6 text-[#c9a993] lg:block">আপনার পাসওয়ার্ড বা ডেটাবেসের গোপন কী এই সাইটে সংরক্ষিত থাকে না।</p>
      </aside>
      <div class="min-w-0 p-5 sm:p-8 lg:p-10">
        <h1 class="text-2xl font-extrabold text-ink sm:text-3xl">{{ title }}</h1>
        <p class="mt-2 text-sm leading-6 text-muted">{{ subtitle }}</p>
        <div class="mt-6"><slot /></div>
      </div>
    </div>
  </section>
</template>
