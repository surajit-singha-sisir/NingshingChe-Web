import { createRouter, type RouteRecordRaw, type RouterHistory } from 'vue-router';

/**
 * The same URLs the site has always had — articles keep /YYYY/MM/slug.kehem, so
 * nothing that is indexed or shared today breaks.
 */
const routes: RouteRecordRaw[] = [
  { path: '/', name: 'home', component: () => import('./pages/HomePage.vue') },
  { path: '/explore', name: 'explore', component: () => import('./pages/ExplorePage.vue') },
  { path: '/gallery', name: 'gallery', component: () => import('./pages/GalleryPage.vue') },
  { path: '/videos', name: 'videos', component: () => import('./pages/VideosPage.vue') },
  { path: '/issues', name: 'issues', component: () => import('./pages/IssuesPage.vue') },
  { path: '/issues/:year(\\d{4})', name: 'issue', component: () => import('./pages/ListingPage.vue'), props: (route) => ({ mode: 'issue', year: Number(route.params.year) }) },
  { path: '/contributors', name: 'contributors', component: () => import('./pages/ContributorsPage.vue') },
  { path: '/reader/:id', name: 'reader-profile', component: () => import('./pages/ReaderProfilePage.vue') },
  { path: '/saved', name: 'saved', component: () => import('./pages/SavedPage.vue') },
  { path: '/history', name: 'history', component: () => import('./pages/HistoryPage.vue') },
  { path: '/settings', name: 'settings', component: () => import('./pages/SettingsPage.vue') },
  { path: '/recent', name: 'recent', component: () => import('./pages/ListingPage.vue'), props: { mode: 'recent' } },
  {
    path: '/featured',
    alias: ['/ফিচার্ড'],
    name: 'featured',
    component: () => import('./pages/ListingPage.vue'),
    props: { mode: 'featured' },
  },
  { path: '/category/:name', name: 'category', component: () => import('./pages/ListingPage.vue'), props: (route) => ({ mode: 'category', name: String(route.params.name) }) },
  { path: '/tag/:name', name: 'tag', component: () => import('./pages/ListingPage.vue'), props: (route) => ({ mode: 'tag', name: String(route.params.name) }) },
  { path: '/author/:name', name: 'author', component: () => import('./pages/ListingPage.vue'), props: (route) => ({ mode: 'author', name: String(route.params.name) }) },
  { path: '/search', name: 'search', component: () => import('./pages/SearchPage.vue') },
  { path: '/lekhok', name: 'authors', component: () => import('./pages/AuthorsPage.vue') },
  { path: '/pdf', name: 'books', component: () => import('./pages/BooksPage.vue') },
  { path: '/read_pdf/:id', name: 'book', component: () => import('./pages/BookReaderPage.vue') },
  { path: '/forum', name: 'forum', component: () => import('./pages/ForumPage.vue') },
  { path: '/forum/:id', name: 'topic', component: () => import('./pages/TopicPage.vue') },
  { path: '/music', name: 'music', component: () => import('./pages/MusicPage.vue') },
  { path: '/studio', name: 'studio', component: () => import('./pages/StudioPage.vue'), meta: { dashboard: true } },
  { path: '/studio/translation', name: 'studio-translation', component: () => import('./pages/StudioTranslationPage.vue'), meta: { dashboard: true } },
  { path: '/studio/articles', name: 'studio-articles', component: () => import('./pages/StudioArticlesPage.vue'), meta: { dashboard: true } },
  { path: '/studio/categories', name: 'studio-categories', component: () => import('./pages/StudioCategoriesPage.vue'), meta: { dashboard: true } },
  { path: '/studio/books', name: 'studio-books', component: () => import('./pages/StudioBooksPage.vue'), meta: { dashboard: true } },
  { path: '/studio/music', name: 'studio-music', component: () => import('./pages/StudioMusicPage.vue'), meta: { dashboard: true } },
  { path: '/studio/forum', name: 'studio-forum', component: () => import('./pages/StudioForumPage.vue'), meta: { dashboard: true } },
  { path: '/studio/writers', name: 'studio-writers', component: () => import('./pages/StudioWritersPage.vue'), meta: { dashboard: true } },
  { path: '/studio/articles/new', name: 'studio-article-new', component: () => import('./pages/StudioArticleEditPage.vue'), meta: { dashboard: true } },
  { path: '/studio/user-articles/:id/edit', name: 'studio-user-article-edit', component: () => import('./pages/StudioArticleEditPage.vue'), meta: { dashboard: true } },
  { path: '/studio/articles/:id/edit', name: 'studio-article-edit', component: () => import('./pages/StudioArticleEditPage.vue'), meta: { dashboard: true } },
  { path: '/login', name: 'login', component: () => import('./pages/LoginPage.vue') },
  { path: '/register', name: 'register', component: () => import('./pages/RegisterPage.vue') },
  { path: '/profile', name: 'profile', component: () => import('./pages/ProfilePage.vue') },
  { path: '/forgot-password', name: 'forgot-password', component: () => import('./pages/ForgotPasswordPage.vue') },
  { path: '/reset-password', name: 'reset-password', component: () => import('./pages/ResetPasswordPage.vue') },
  { path: '/auth/callback', name: 'auth-callback', component: () => import('./pages/AuthCallbackPage.vue') },
  { path: '/:year(\\d{4})/:month(\\d{2})/:slug', name: 'article', component: () => import('./pages/ArticlePage.vue') },
  { path: '/info', name: 'info', component: () => import('./pages/InfoPage.vue') },
  { path: '/about-us', name: 'about', component: () => import('./pages/StaticPage.vue'), props: { source: 'about' } },
  { path: '/contact', name: 'contact', component: () => import('./pages/StaticPage.vue'), props: { source: 'contact' } },
  { path: '/social-activities', name: 'social', component: () => import('./pages/StaticPage.vue'), props: { source: 'social' } },
  { path: '/blog_submission', name: 'submit', component: () => import('./pages/StaticPage.vue'), props: { source: 'submit' } },
  { path: '/privacy-policy', name: 'privacy', component: () => import('./pages/StaticPage.vue'), props: { source: 'privacy' } },
  { path: '/delete-account', name: 'delete-account', component: () => import('./pages/StaticPage.vue'), props: { source: 'delete-account' } },
  { path: '/my-dashboard', name: 'reader-dashboard', component: () => import('./pages/DashboardPage.vue') },
  { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('./pages/NotFoundPage.vue') },
];

export function createAppRouter(history: RouterHistory) {
  return createRouter({
    history,
    routes,
    scrollBehavior(to, from, saved) {
      if (saved) return saved;
      if (to.hash) return { el: to.hash, behavior: 'smooth' };
      if (to.path === from.path) return false;
      return { top: 0 };
    },
  });
}
