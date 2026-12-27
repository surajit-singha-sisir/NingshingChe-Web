<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { initializeReaderSettings, useReaderSettings } from '../composables/useReaderSettings';
import { applyThemePreference, initializeTheme, themePreference, type ThemePreference } from '../theme';
import { initializeReaderLibrary, useReaderLibrary } from '../composables/useReaderLibrary';
import { useAuth } from '../composables/useAuth';
import { supabaseBrowser } from '../supabase';
import { useMeta } from '../composables/useMeta';
import { bn, toast } from '../../utils';

const settings = useReaderSettings();
const library = useReaderLibrary();
const { user } = useAuth();
const preference = ref<ThemePreference>('system');
const font = ref(1);
const autoPlay = ref(true);
const reduceMotion = ref(false);
const notifications = ref(true);
const language = ref<'bn' | 'en'>('bn');
const message = ref('');
const themes: { id: ThemePreference; label: string; icon: string }[] = [{ id: 'system', label: 'সিস্টেম', icon: 'fa-desktop' }, { id: 'light', label: 'লাইট', icon: 'fa-sun' }, { id: 'dark', label: 'ডার্ক', icon: 'fa-moon' }];
useMeta(() => ({ title: 'সেটিংস', path: '/settings', noindex: true }));
onMounted(() => {
  initializeTheme(); initializeReaderSettings(); initializeReaderLibrary();
  preference.value = themePreference();
  font.value = settings.fontScale.value;
  autoPlay.value = settings.autoPlay.value;
  reduceMotion.value = settings.reduceMotion.value;
  notifications.value = settings.notifications.value;
  language.value = settings.language.value;
});
function chooseTheme(value: ThemePreference): void { preference.value = value; applyThemePreference(value); initializeTheme(); toast('থিম পরিবর্তন হয়েছে'); }
function changeFont(event: Event): void { font.value = Number((event.target as HTMLInputElement).value); settings.setFontScale(font.value); }
function changeAutoPlay(event: Event): void { autoPlay.value = (event.target as HTMLInputElement).checked; settings.setAutoPlay(autoPlay.value); }
function changeMotion(event: Event): void { reduceMotion.value = (event.target as HTMLInputElement).checked; settings.setReduceMotion(reduceMotion.value); }
function changeLanguage(event: Event): void { language.value = (event.target as HTMLSelectElement).value as 'bn' | 'en'; settings.setReaderLanguage(language.value); }
async function changeNotifications(event: Event): Promise<void> {
  notifications.value = (event.target as HTMLInputElement).checked;
  settings.setNotifications(notifications.value);
  if (!user.value) return;
  const client = supabaseBrowser();
  if (!client) return;
  const { error } = await client.from('profiles').update({ notifications_enabled: notifications.value }).eq('id', user.value.id);
  message.value = error ? 'এই ব্রাউজারে সেভ হয়েছে; প্রোফাইলে সিঙ্ক করা যায়নি।' : 'নোটিফিকেশনের পছন্দ সংরক্ষণ হয়েছে।';
}
function clearHistory(): void { if (window.confirm('পঠনের ইতিহাস মুছবেন?')) { library.clearHistory(); toast('পঠনের ইতিহাস মুছে ফেলা হয়েছে'); } }
</script>

<template>
  <div class="nc-container-narrow nc-page">
    <header class="mb-6 border-b border-line pb-5"><p class="text-xs font-bold uppercase tracking-[0.2em] text-brand">আপনার অভিজ্ঞতা</p><h1 class="mt-2 text-3xl font-extrabold text-ink sm:text-4xl"><i class="fa-solid fa-sliders mr-2 text-brand" aria-hidden="true"></i>সেটিংস</h1><p class="mt-2 text-muted">পঠন, থিম ও মিউজিক প্লেয়ারের পছন্দ এই ব্রাউজারে মনে রাখা হয়</p></header>
    <p v-if="message" class="mb-5 rounded-xl bg-soft p-4 text-sm text-ink2" role="status">{{ message }}</p>

    <section class="rounded-2xl border border-line bg-surface p-5">
      <h2 class="text-xl font-bold text-ink"><i class="fa-solid fa-circle-half-stroke mr-2 text-brand" aria-hidden="true"></i>থিম</h2><p class="mt-1 text-sm text-muted">সিস্টেম বেছে নিলে ডিভাইসের লাইট/ডার্ক পছন্দ অনুসরণ করবে।</p>
      <div class="mt-4 grid grid-cols-3 gap-2"><button v-for="item in themes" :key="item.id" type="button" :class="['flex min-h-20 flex-col items-center justify-center gap-2 rounded-xl border text-sm font-semibold', preference === item.id ? 'border-brand bg-soft text-brand' : 'border-line text-ink2 hover:border-brand']" @click="chooseTheme(item.id)"><i :class="['fa-solid', item.icon, 'text-xl']" aria-hidden="true"></i>{{ item.label }}</button></div>
    </section>

    <section class="mt-5 rounded-2xl border border-line bg-surface p-5">
      <div class="flex items-center justify-between gap-3"><h2 class="text-xl font-bold text-ink"><i class="fa-solid fa-text-height mr-2 text-brand" aria-hidden="true"></i>লেখার আকার</h2><span class="rounded-full bg-soft px-3 py-1 text-sm font-bold text-brand">{{ bn(Math.round(font * 100)) }}%</span></div>
      <input class="mt-5 w-full accent-[#29348f]" type="range" min="0.85" max="1.4" step="0.05" :value="font" aria-label="লেখার আকার" @input="changeFont" /><div class="mt-1 flex justify-between text-xs text-muted"><span>ছোট</span><span>বড়</span></div>
      <p class="mt-4 rounded-xl bg-soft p-3 text-sm leading-7 text-ink2">এটি প্রবন্ধের পাঠ্যের আকার পরিবর্তন করে; মেনু ও নেভিগেশন অপরিবর্তিত থাকে।</p>
    </section>

    <section class="mt-5 rounded-2xl border border-line bg-surface p-5">
      <h2 class="text-xl font-bold text-ink"><i class="fa-solid fa-gear mr-2 text-brand" aria-hidden="true"></i>পঠন ও প্লে</h2>
      <div class="mt-4 grid gap-4">
        <label class="flex items-center justify-between gap-4"><span><span class="block font-semibold text-ink">সঙ্গীত অটোপ্লে</span><span class="mt-1 block text-sm text-muted">তালিকা পরিবর্তনের সময় পরবর্তী গান চালানো</span></span><input type="checkbox" class="h-5 w-5 accent-[#29348f]" :checked="autoPlay" @change="changeAutoPlay" /></label>
        <label class="flex items-center justify-between gap-4 border-t border-line pt-4"><span><span class="block font-semibold text-ink">কমান মোশন</span><span class="mt-1 block text-sm text-muted">অ্যানিমেশন ও স্মুথ স্ক্রল কমান</span></span><input type="checkbox" class="h-5 w-5 accent-[#29348f]" :checked="reduceMotion" @change="changeMotion" /></label>
        <label class="flex items-center justify-between gap-4 border-t border-line pt-4"><span><span class="block font-semibold text-ink">ভাষা</span><span class="mt-1 block text-sm text-muted">পছন্দ সংরক্ষণ; বর্তমান কনটেন্ট বাংলা</span></span><select class="rounded-xl border border-line bg-background px-3 py-2 text-ink" :value="language" @change="changeLanguage"><option value="bn">বাংলা</option><option value="en">English</option></select></label>
        <label class="flex items-center justify-between gap-4 border-t border-line pt-4"><span><span class="block font-semibold text-ink">নোটিফিকেশন</span><span class="mt-1 block text-sm text-muted">{{ user ? 'পাঠকের প্রোফাইলে সংরক্ষণ হবে' : 'এই ব্রাউজারে পছন্দ রাখা হবে; লগইন করলে প্রোফাইলেও যুক্ত হবে' }}</span></span><input type="checkbox" class="h-5 w-5 accent-[#29348f]" :checked="notifications" @change="changeNotifications" /></label>
      </div>
    </section>

    <section class="mt-5 rounded-2xl border border-line bg-surface p-5">
      <h2 class="text-xl font-bold text-ink"><i class="fa-solid fa-database mr-2 text-brand" aria-hidden="true"></i>আপনার ডেটা</h2><p class="mt-1 text-sm text-muted">সংরক্ষণ ও ইতিহাস এই ডিভাইসের ব্রাউজারে থাকে।</p>
      <div class="mt-4 flex flex-wrap gap-3"><router-link class="nc-btn-secondary" to="/saved"><i class="fa-regular fa-bookmark" aria-hidden="true"></i> সংরক্ষিত</router-link><router-link class="nc-btn-secondary" to="/history"><i class="fa-solid fa-clock-rotate-left" aria-hidden="true"></i> ইতিহাস</router-link><button type="button" class="nc-btn-secondary" @click="clearHistory"><i class="fa-regular fa-trash-can" aria-hidden="true"></i> ইতিহাস মুছুন</button></div>
    </section>
    <p class="mt-6 text-center text-xs leading-6 text-muted">নিরাপদ পাঠকের অ্যাকাউন্ট Supabase Auth দিয়ে পরিচালিত; স্টাফ কোষাধ্যক্ষ লগইন আলাদা।</p>
  </div>
</template>
