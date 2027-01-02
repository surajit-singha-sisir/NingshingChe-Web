import type { DashboardNavGroup } from './dashboard';

export const studioNavGroups: DashboardNavGroup[] = [
  { label: 'Workspace', items: [{ id: 'overview', label: 'Overview', icon: 'fa-gauge-high' }] },
  {
    label: 'Content',
    items: [
      { id: 'articles', label: 'Articles', icon: 'fa-newspaper' },
      { id: 'categories', label: 'Categories', icon: 'fa-layer-group' },
      { id: 'writers', label: 'Writers', icon: 'fa-users' },
      { id: 'submissions', label: 'Submissions', icon: 'fa-inbox' },
      { id: 'comments', label: 'Comments', icon: 'fa-comments' },
      { id: 'media', label: 'Media', icon: 'fa-photo-film' },
      { id: 'books', label: 'Books', icon: 'fa-book-open' },
      { id: 'music', label: 'Music', icon: 'fa-music' },
    ],
  },
  {
    label: 'Community',
    items: [
      { id: 'forum', label: 'Forum', icon: 'fa-comments' },
      { id: 'people', label: 'People', icon: 'fa-users' },
    ],
  },
  {
    label: 'System',
    items: [
      { id: 'analytics', label: 'Analytics', icon: 'fa-chart-line' },
      { id: 'translation', label: 'Translation', icon: 'fa-language' },
      { id: 'settings', label: 'Settings', icon: 'fa-gear' },
    ],
  },
];

export const studioNavItems = studioNavGroups.flatMap((group) => group.items);
