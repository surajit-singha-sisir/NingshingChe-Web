export interface DashboardNavItem {
  id: string;
  label: string;
  icon: string;
}

export interface DashboardNavGroup {
  label: string;
  items: DashboardNavItem[];
}

export interface DashboardStat {
  label: string;
  value: string;
  detail: string;
  icon: string;
  trend: 'up' | 'neutral' | 'down';
}

export interface DataTableColumn {
  key: string;
  label: string;
  sortable?: boolean;
  class?: string;
}
