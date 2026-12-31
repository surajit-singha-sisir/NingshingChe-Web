<script setup lang="ts" generic="T extends { id: string | number }">
import type { DataTableColumn } from '../../dashboard';

defineProps<{
  columns: DataTableColumn[];
  rows: T[];
  sortKey: string;
  sortDirection: 'asc' | 'desc';
}>();

const emit = defineEmits<{
  sort: [key: string];
}>();
</script>

<template>
  <div class="overflow-x-auto rounded-2xl border border-line bg-surface shadow-card">
    <table class="w-full min-w-[760px] border-collapse text-left">
      <thead class="bg-soft/70">
        <tr>
          <th
            v-for="column in columns"
            :key="column.key"
            scope="col"
            class="border-b border-line px-4 py-3 text-xs font-bold uppercase tracking-wider text-muted"
            :class="column.class"
            :aria-sort="column.sortable && sortKey === column.key ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none'"
          >
            <button
              v-if="column.sortable"
              type="button"
              class="inline-flex min-h-8 items-center gap-2 rounded-md text-left transition hover:text-brand focus:outline-none focus:ring-2 focus:ring-brand"
              @click="emit('sort', column.key)"
            >
              {{ column.label }}
              <i
                :class="[
                  'fa-solid',
                  sortKey === column.key ? (sortDirection === 'asc' ? 'fa-sort-up' : 'fa-sort-down') : 'fa-sort',
                ]"
                aria-hidden="true"
              ></i>
              <span class="sr-only">{{ sortKey === column.key ? `Sorted ${sortDirection === 'asc' ? 'ascending' : 'descending'}` : 'Sort by' }}</span>
            </button>
            <span v-else>{{ column.label }}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.id" class="transition hover:bg-soft/40">
          <td v-for="column in columns" :key="column.key" class="border-b border-line px-4 py-4 align-middle last:border-b-0" :class="column.class">
            <slot :name="column.key" :row="row" />
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
