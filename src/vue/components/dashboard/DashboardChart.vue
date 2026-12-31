<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { Chart as ChartInstance, ChartConfiguration } from 'chart.js';

const props = defineProps<{
  type: 'line' | 'bar' | 'doughnut';
  labels: string[];
  values: number[];
  label: string;
  color?: string;
  colors?: string[];
  theme: 'light' | 'dark';
}>();

const canvas = ref<HTMLCanvasElement | null>(null);
let chart: ChartInstance | null = null;
let renderVersion = 0;

function css(name: string, fallback: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

async function renderChart(): Promise<void> {
  const version = ++renderVersion;
  if (!canvas.value) return;

  // Load Chart.js only in the browser; the dashboard is also server-rendered.
  const { Chart, registerables } = await import('chart.js');
  Chart.register(...registerables);
  if (version !== renderVersion || !canvas.value) return;

  chart?.destroy();
  const accent = props.color || css('--accent', '#29348f');
  const ink = css('--ink', '#171b2e');
  const muted = css('--muted', '#697083');
  const line = css('--line', '#dee2ee');
  const surface = css('--surface', '#ffffff');
  const isDoughnut = props.type === 'doughnut';
  const fill = accent.startsWith('#') && accent.length === 7 ? `${accent}1A` : 'rgba(41, 52, 143, 0.12)';
  const palette = props.colors?.length
    ? props.colors
    : [accent, '#5367c7', '#aebcf5', '#a78bfa', '#f59e0b'];

  const dataset = {
    label: props.label,
    data: props.values,
    borderColor: isDoughnut ? surface : accent,
    backgroundColor: isDoughnut ? palette : props.type === 'line' ? fill : accent,
    borderWidth: isDoughnut ? 2 : props.type === 'line' ? 2 : 0,
    fill: props.type === 'line',
    tension: props.type === 'line' ? 0.35 : 0,
    pointRadius: props.type === 'line' ? 0 : undefined,
    borderRadius: props.type === 'bar' ? 8 : undefined,
    maxBarThickness: props.type === 'bar' ? 42 : undefined,
    hoverOffset: isDoughnut ? 8 : undefined,
  };
  const options = {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 350 },
    plugins: {
      legend: {
        display: isDoughnut,
        labels: { color: ink, usePointStyle: true, boxWidth: 8, boxHeight: 8 },
      },
      tooltip: {
        backgroundColor: surface,
        titleColor: ink,
        bodyColor: ink,
        borderColor: line,
        borderWidth: 1,
      },
    },
    ...(isDoughnut ? {} : {
      scales: {
        x: { grid: { color: line }, ticks: { color: muted } },
        y: { beginAtZero: true, grid: { color: line }, ticks: { color: muted } },
      },
    }),
  };

  chart = new Chart(canvas.value, {
    type: props.type,
    data: { labels: props.labels, datasets: [dataset] },
    options,
  } as ChartConfiguration);
}

onMounted(() => { void renderChart(); });
watch(() => props.theme, () => { void renderChart(); });
onBeforeUnmount(() => {
  renderVersion += 1;
  chart?.destroy();
  chart = null;
});
</script>

<template>
  <div class="relative h-72 w-full">
    <canvas ref="canvas" class="h-full w-full" role="img" :aria-label="`${label} chart`"></canvas>
  </div>
</template>
