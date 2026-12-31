<script setup lang="ts">
import StudioShell from '../components/dashboard/StudioShell.vue';
import TranslationPanel from '../components/dashboard/TranslationPanel.vue';
import { useMeta } from '../composables/useMeta';

useMeta(() => ({ title: 'Translation — Editorial Dashboard', path: '/studio/translation', noindex: true }));
</script>

<template>
  <StudioShell active="translation">
    <TranslationPanel />
  </StudioShell>
</template>
