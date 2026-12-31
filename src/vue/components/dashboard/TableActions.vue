<script setup lang="ts">
withDefaults(defineProps<{
  editLabel: string;
  deleteLabel: string;
  editTo?: string;
}>(), {
  editTo: undefined,
});

const emit = defineEmits<{
  edit: [];
  delete: [];
}>();
</script>

<template>
  <div class="flex items-center justify-end gap-2">
    <router-link
      v-if="editTo"
      :to="editTo"
      class="grid h-10 w-10 place-items-center rounded-xl border border-line bg-soft text-ink2 transition hover:border-brand hover:bg-brand hover:text-accentink focus:outline-none focus:ring-2 focus:ring-brand"
      :aria-label="editLabel"
      :title="editLabel"
    >
      <i class="fa-solid fa-pen" aria-hidden="true"></i>
      <span class="sr-only">{{ editLabel }}</span>
    </router-link>
    <button
      v-else
      type="button"
      class="grid h-10 w-10 place-items-center rounded-xl border border-line bg-soft text-ink2 transition hover:border-brand hover:bg-brand hover:text-accentink focus:outline-none focus:ring-2 focus:ring-brand"
      :aria-label="editLabel"
      :title="editLabel"
      @click="emit('edit')"
    >
      <i class="fa-solid fa-pen" aria-hidden="true"></i>
      <span class="sr-only">{{ editLabel }}</span>
    </button>
    <button
      type="button"
      class="grid h-10 w-10 place-items-center rounded-xl border border-red-200 bg-red-50 text-red-600 transition hover:border-red-600 hover:bg-red-600 hover:text-white focus:outline-none focus:ring-2 focus:ring-red-500"
      :aria-label="deleteLabel"
      :title="deleteLabel"
      @click="emit('delete')"
    >
      <i class="fa-regular fa-trash-can" aria-hidden="true"></i>
      <span class="sr-only">{{ deleteLabel }}</span>
    </button>
  </div>
</template>
