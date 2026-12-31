<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import DashboardChart from '../components/dashboard/DashboardChart.vue';
import StudioShell from '../components/dashboard/StudioShell.vue';
import TranslationPanel from '../components/dashboard/TranslationPanel.vue';
import { useMeta } from '../composables/useMeta';
import { studioNavItems } from '../studio-nav';
import type { DashboardStat } from '../dashboard';

const route = useRoute();
const router = useRouter();
const activeSection = computed(() => {
  const requested = route.query.section;
  return typeof requested === 'string' && studioNavItems.some((item) => item.id === requested)
    ? requested
    : 'overview';
});
const activeItem = computed(() => studioNavItems.find((item) => item.id === activeSection.value) || studioNavItems[0]);

useMeta(() => ({
  title: activeSection.value === 'overview' ? 'Editorial Dashboard' : `${activeItem.value.label} — Editorial Dashboard`,
  path: '/studio',
  noindex: true,
}));

const stats: DashboardStat[] = [
  { label: 'Total reads', value: '8,450', detail: '12.4% vs last week', icon: 'fa-eye', trend: 'up' },
  { label: 'Published articles', value: '62', detail: '4 scheduled', icon: 'fa-newspaper', trend: 'neutral' },
  { label: 'Pending reviews', value: '17', detail: '3 need attention', icon: 'fa-inbox', trend: 'down' },
  { label: 'Registered readers', value: '1,284', detail: '68 this month', icon: 'fa-users', trend: 'up' },
];

// Preview figures keep the shell useful before the dashboard API is connected.
const readership = {
  labels: ['Dec 18', 'Dec 19', 'Dec 20', 'Dec 21', 'Dec 22', 'Dec 23', 'Dec 24', 'Dec 25', 'Dec 26', 'Dec 27', 'Dec 28', 'Dec 29', 'Dec 30', 'Dec 31'],
  values: [412, 388, 455, 501, 470, 532, 618, 590, 644, 701, 668, 726, 782, 845],
};
const contentMix = {
  labels: ['Articles', 'Books', 'Music', 'Videos', 'Gallery'],
  values: [62, 24, 18, 9, 7],
  colors: ['#29348f', '#5367c7', '#aebcf5', '#a78bfa', '#f59e0b'],
};
const submissions = { labels: ['Week 1', 'Week 2', 'Week 3', 'Week 4'], values: [28, 41, 36, 52] };

function goOverview(): void {
  void router.push('/studio');
}
</script>

<template>
  <StudioShell :active="activeSection" v-slot="{ theme }">
    <section v-if="activeSection === 'overview'" aria-labelledby="overview-heading">
      <div class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p class="text-xs font-bold uppercase tracking-[0.16em] text-brand">Editorial overview</p>
          <h2 id="overview-heading" class="mt-1 text-2xl font-extrabold text-ink sm:text-3xl">Good morning, Editor</h2>
          <p class="mt-2 max-w-2xl text-sm text-muted sm:text-base">A clear view of readership, content and the review queue.</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <span class="inline-flex min-h-10 items-center gap-2 rounded-xl border border-line bg-soft px-3 text-xs font-bold text-brand"><i class="fa-solid fa-flask" aria-hidden="true"></i> Preview data</span>
          <router-link to="/" class="inline-flex min-h-10 items-center gap-2 rounded-xl bg-brand px-4 text-sm font-bold text-accentink transition hover:opacity-90"><i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i> View website</router-link>
        </div>
      </div>

      <div class="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <article v-for="stat in stats" :key="stat.label" class="rounded-2xl border border-line bg-surface p-5 shadow-card">
          <div class="flex items-start justify-between gap-3">
            <div>
              <p class="text-xs font-bold uppercase tracking-wider text-muted">{{ stat.label }}</p>
              <p class="mt-2 text-3xl font-extrabold tracking-tight text-ink">{{ stat.value }}</p>
            </div>
            <span class="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-soft text-brand"><i :class="['fa-solid', stat.icon]" aria-hidden="true"></i></span>
          </div>
          <p class="mt-4 text-xs font-semibold" :class="stat.trend === 'up' ? 'text-emerald-600' : stat.trend === 'down' ? 'text-rose-600' : 'text-muted'">
            <i :class="['fa-solid', stat.trend === 'up' ? 'fa-arrow-trend-up' : stat.trend === 'down' ? 'fa-arrow-trend-down' : 'fa-minus', 'mr-1']" aria-hidden="true"></i>{{ stat.detail }}
          </p>
        </article>
      </div>

      <div class="mt-6 grid grid-cols-1 gap-5 xl:grid-cols-3">
        <section class="rounded-2xl border border-line bg-surface p-5 shadow-card xl:col-span-2">
          <div class="mb-5 flex items-start justify-between gap-3">
            <div><h2 class="text-lg font-bold text-ink">Readership</h2><p class="mt-1 text-sm text-muted">Sample reads per day, last 14 days</p></div>
            <span class="rounded-full bg-soft px-3 py-1 text-xs font-bold text-brand">14 days</span>
          </div>
          <DashboardChart type="line" :labels="readership.labels" :values="readership.values" label="Daily reads" :theme="theme" />
        </section>
        <section class="rounded-2xl border border-line bg-surface p-5 shadow-card">
          <div class="mb-5"><h2 class="text-lg font-bold text-ink">Content mix</h2><p class="mt-1 text-sm text-muted">Sample published items by type</p></div>
          <DashboardChart type="doughnut" :labels="contentMix.labels" :values="contentMix.values" :colors="contentMix.colors" label="Content by type" :theme="theme" />
        </section>
      </div>

      <div class="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section class="rounded-2xl border border-line bg-surface p-5 shadow-card">
          <div class="mb-5"><h2 class="text-lg font-bold text-ink">Submissions</h2><p class="mt-1 text-sm text-muted">Sample contributor submissions per week</p></div>
          <DashboardChart type="bar" :labels="submissions.labels" :values="submissions.values" label="Weekly submissions" :theme="theme" />
        </section>
        <section class="rounded-2xl border border-line bg-surface p-5 shadow-card">
          <div class="mb-5 flex items-center justify-between gap-3"><h2 class="text-lg font-bold text-ink">Quick actions</h2><i class="fa-solid fa-bolt text-brand" aria-hidden="true"></i></div>
          <div class="grid gap-3">
            <router-link to="/my-dashboard" class="flex items-center gap-3 rounded-xl border border-line p-4 transition hover:border-brand hover:bg-soft"><span class="grid h-10 w-10 place-items-center rounded-xl bg-soft text-brand"><i class="fa-solid fa-chart-pie" aria-hidden="true"></i></span><span><span class="block font-bold text-ink">Reader dashboard</span><span class="mt-1 block text-xs text-muted">View reader activity</span></span></router-link>
          </div>
          <p class="mt-5 rounded-xl bg-soft p-3 text-xs leading-5 text-muted"><i class="fa-solid fa-circle-info mr-2 text-brand" aria-hidden="true"></i>These figures are preview data. Connect the dashboard API to replace them with live metrics.</p>
        </section>
      </div>
    </section>

    <TranslationPanel v-else-if="activeSection === 'translation'" />

    <section v-else class="grid min-h-[60vh] place-items-center rounded-2xl border border-dashed border-line bg-surface p-8 text-center" aria-labelledby="section-heading">
      <div class="max-w-md">
        <span class="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-soft text-2xl text-brand"><i :class="['fa-solid', activeItem.icon]" aria-hidden="true"></i></span>
        <h2 id="section-heading" class="mt-5 text-2xl font-extrabold text-ink">{{ activeItem.label }}</h2>
        <p class="mt-2 text-sm leading-6 text-muted">This module is ready for the next dashboard build. The responsive shell and navigation are already in place.</p>
        <button type="button" class="mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand px-5 text-sm font-bold text-accentink" @click="goOverview"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Back to overview</button>
      </div>
    </section>
  </StudioShell>
</template>
