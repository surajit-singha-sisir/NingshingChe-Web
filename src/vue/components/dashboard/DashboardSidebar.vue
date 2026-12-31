<script setup lang="ts">
import type { DashboardNavGroup } from '../../dashboard';

defineProps<{
  open: boolean;
  collapsed: boolean;
  groups: DashboardNavGroup[];
  active: string;
}>();

const emit = defineEmits<{
  close: [];
  select: [id: string];
  toggleCollapse: [];
}>();
</script>

<template>
  <div>
    <button
      v-if="open"
      type="button"
      class="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-sm lg:hidden"
      aria-label="Close navigation"
      @click="emit('close')"
    ></button>

    <aside
      id="dashboard-sidebar"
      class="fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-line bg-surface shadow-2xl transition-all duration-300 lg:translate-x-0"
      :class="[open ? 'translate-x-0' : '-translate-x-full', collapsed ? 'lg:w-20' : 'lg:w-72']"
      aria-label="Dashboard navigation"
    >
      <div class="flex h-20 shrink-0 items-center gap-3 border-b border-line px-5" :class="collapsed ? 'lg:justify-center lg:px-0' : ''">
        <span class="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand text-xl font-bold text-accentink" aria-hidden="true">ন</span>
        <div class="min-w-0" :class="collapsed ? 'lg:hidden' : ''">
          <p class="truncate text-lg font-extrabold text-ink">Ningshing Che</p>
          <p class="truncate text-xs text-muted">Editorial workspace</p>
        </div>
        <button type="button" class="ml-auto grid h-10 w-10 shrink-0 place-items-center rounded-xl text-muted transition hover:bg-soft hover:text-brand lg:hidden" aria-label="Close navigation" @click="emit('close')">
          <i class="fa-solid fa-xmark" aria-hidden="true"></i>
        </button>
        <button type="button" class="ml-auto hidden h-10 w-10 shrink-0 place-items-center rounded-xl text-muted transition hover:bg-soft hover:text-brand lg:grid" :aria-label="collapsed ? 'Expand sidebar' : 'Collapse sidebar'" @click="emit('toggleCollapse')">
          <i :class="['fa-solid', collapsed ? 'fa-chevrons-right' : 'fa-chevrons-left']" aria-hidden="true"></i>
        </button>
      </div>

      <nav class="flex-1 overflow-y-auto px-3 py-5" aria-label="Dashboard sections">
        <div v-for="group in groups" :key="group.label" class="mb-5">
          <p class="px-3 pb-2 text-[0.65rem] font-bold uppercase tracking-[0.16em] text-muted" :class="collapsed ? 'lg:hidden' : ''">{{ group.label }}</p>
          <div class="space-y-1">
            <button
              v-for="item in group.items"
              :key="item.id"
              type="button"
              class="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition"
              :class="[
                active === item.id ? 'bg-brand text-accentink shadow-card' : 'text-ink2 hover:bg-soft hover:text-brand',
                collapsed ? 'lg:justify-center lg:px-0' : '',
              ]"
              :title="collapsed ? item.label : undefined"
              :aria-current="active === item.id ? 'page' : undefined"
              @click="emit('select', item.id)"
            >
              <i :class="['fa-solid', item.icon, 'w-5 text-center text-base']" aria-hidden="true"></i>
              <span class="truncate" :class="collapsed ? 'lg:hidden' : ''">{{ item.label }}</span>
            </button>
          </div>
        </div>
      </nav>

      <div class="border-t border-line p-3">
        <router-link to="/admin" class="flex items-center gap-3 rounded-xl p-2 text-ink2 transition hover:bg-soft hover:text-brand" :class="collapsed ? 'lg:justify-center' : ''" title="Staff console">
          <span class="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-soft text-brand"><i class="fa-solid fa-user-shield" aria-hidden="true"></i></span>
          <span class="min-w-0" :class="collapsed ? 'lg:hidden' : ''">
            <span class="block truncate text-sm font-bold">Editorial team</span>
            <span class="block text-xs text-muted">Staff console</span>
          </span>
        </router-link>
      </div>
    </aside>
  </div>
</template>
