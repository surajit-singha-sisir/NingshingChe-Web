import { ApiError } from './api';
import type {
  ImgbbUploadResult,
  StudioArticle,
  StudioArticleList,
  StudioArticleOptions,
  StudioArticleUpdate,
  StudioBook,
  StudioBookInput,
  StudioBookList,
  StudioBookUpdate,
  StudioMusicInput,
  StudioMusicList,
  StudioMusicOptions,
  StudioMusicTrack,
  StudioMusicUpdate,
  StudioForumCategory,
  StudioForumCategoryInput,
  StudioForumCategoryUpdate,
  StudioForumDiscussion,
  StudioForumDiscussionInput,
  StudioForumDiscussionUpdate,
  StudioForumPayload,
  StudioForumReply,
  StudioForumReplyInput,
  StudioForumReplyUpdate,
  StudioCategory,
  StudioCategoryInput,
  StudioCategoryList,
  StudioCategoryUpdate,
  StudioTagList,
  StudioWriter,
  StudioWriterInput,
  StudioWriterList,
  StudioTranslationExport,
  StudioTranslationInputRow,
  StudioTranslationLanguage,
  StudioTranslationPayload,
  StudioTranslationWriteResult,
  StudioUserArticle,
  StudioUserArticleList,
  StudioUserArticleUpdate,
} from './types';

const SESSION_KEY = 'nc:admin-session';
const BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? '';

interface StoredStudioSession {
  version?: number;
  mode?: string;
  token?: string;
  expiresAt?: number;
}

/**
 * Read the same server-issued session written by public/dashboard/assets/js/auth.js.
 * No Supabase key is read or written here, and the token is only sent to our
 * same-origin protected API (or the configured API origin).
 */
export function studioSessionToken(): string | null {
  if (typeof window === 'undefined') return null;
  for (const storage of [window.sessionStorage, window.localStorage]) {
    try {
      const raw = storage.getItem(SESSION_KEY);
      if (!raw) continue;
      const saved = JSON.parse(raw) as StoredStudioSession;
      if (
        saved.version === 2
        && saved.mode === 'supabase-rbac'
        && typeof saved.token === 'string'
        && saved.token
        && Number.isFinite(saved.expiresAt)
        && (saved.expiresAt as number) > Date.now()
      ) return saved.token;
    } catch {
      // Try the other storage area; the standalone login uses both.
    }
  }
  return null;
}

export function hasStudioSession(): boolean {
  return Boolean(studioSessionToken());
}

type StudioMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE';
export interface ImgbbUploadInput {
  image: string;
  name?: string;
  filename?: string;
  originalName?: string;
  mime?: string;
}

async function request<T>(method: StudioMethod, path: string, body?: unknown): Promise<T> {
  const token = studioSessionToken();
  if (!token) throw new ApiError(401, 'Sign in to the editorial dashboard to continue.', 'unauthorized');
  if (!BASE && import.meta.env.VITE_STATIC_HOST === '1') {
    throw new ApiError(0, 'Open the live site to manage Studio articles.', 'offline');
  }

  let response: Response;
  try {
    response = await fetch(BASE ? `${BASE}${path}` : path, {
      method,
      headers: {
        accept: 'application/json',
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        'x-dashboard-session': token,
      },
      credentials: 'same-origin',
      cache: 'no-store',
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'The Studio could not be reached. Check your connection.', 'network');
  }

  const payload = (await response.json().catch(() => null)) as
    | { error?: { message?: string; code?: string } }
    | null;
  if (!response.ok) {
    throw new ApiError(
      response.status,
      payload?.error?.message || `Studio request failed (${response.status}).`,
      payload?.error?.code || 'error',
    );
  }
  return payload as T;
}

const articlePath = (id: string): string => `/api/studio/articles/${encodeURIComponent(id)}`;
const userArticlePath = (id: string): string => `/api/studio/user-articles/${encodeURIComponent(id)}`;
const writerPath = (id: string): string => `/api/studio/writers/${encodeURIComponent(id)}`;
const bookPath = (id: string): string => `/api/studio/books/${encodeURIComponent(id)}`;
const musicPath = (id: string): string => `/api/studio/music/${encodeURIComponent(id)}`;
const forumCategoryPath = (id: string): string => `/api/studio/forum/categories/${encodeURIComponent(id)}`;
const forumDiscussionPath = (id: string): string => `/api/studio/forum/discussions/${encodeURIComponent(id)}`;
const forumReplyPath = (id: string): string => `/api/studio/forum/replies/${encodeURIComponent(id)}`;

const databaseFields: Record<keyof StudioArticleUpdate, string> = {
  title: 'title',
  subtitle: 'sub_title',
  image: 'image',
  imgbbDeleteUrl: 'imgbb_delete_url',
  imageMeta: 'image_meta',
  inlineMedia: 'inline_media',
  content: 'content',
  category: 'category_title',
  categorySlug: 'category_slug',
  categoryId: 'category_id',
  author: 'author_name',
  authorImage: 'author_image',
  authorId: 'author_id',
  tags: 'tags',
  slug: 'slug',
  publishedDate: 'published_date',
  seoDescription: 'seo_description',
  status: 'status',
  featured: 'is_feature',
  slider: 'is_slider',
  special: 'is_special_article',
};

function updatePayload(update: StudioArticleUpdate): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  for (const [field, column] of Object.entries(databaseFields) as [keyof StudioArticleUpdate, string][]) {
    const value = update[field];
    if (value !== undefined) payload[column] = value;
  }
  return payload;
}

const userDatabaseFields: Record<keyof StudioUserArticleUpdate, string> = {
  title: 'title',
  contentTitle: 'content_title',
  thumbnail: 'thumbnail',
  imgbbDeleteUrl: 'imgbb_delete_url',
  thumbnailMeta: 'thumbnail_meta',
  inlineMedia: 'inline_media',
  content: 'content',
  categoryId: 'category_id',
  writerName: 'writer_name',
  writerDesignation: 'writer_designation',
  writerProfileImage: 'writer_profile_image',
  writerProfileDeleteUrl: 'writer_profile_delete_url',
  writerProfileMeta: 'writer_profile_meta',
  writerEmail: 'writer_email',
  writerFacebook: 'writer_facebook',
  designation: 'designation',
  address: 'address',
  phone: 'phone',
  tags: 'tags',
  slug: 'slug',
  seoTitle: 'seo_title',
  seoDescription: 'seo_description',
  status: 'status',
  featured: 'is_feature',
  slider: 'is_slider',
  special: 'is_special_article',
};

function userArticleUpdatePayload(update: StudioUserArticleUpdate): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  for (const [field, column] of Object.entries(userDatabaseFields) as [keyof StudioUserArticleUpdate, string][]) {
    const value = update[field];
    if (value !== undefined) payload[column] = value;
  }
  return payload;
}

function categoryPayload(category: StudioCategoryUpdate): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  if (category.title !== undefined) payload.title = category.title;
  if (category.slug !== undefined) payload.slug = category.slug;
  if (category.subTitle !== undefined) payload.sub_title = category.subTitle;
  if (category.iconName !== undefined) payload.icon_name = category.iconName;
  if (category.thumbnail !== undefined) payload.thumbnail = category.thumbnail;
  return payload;
}

export const studioApi = {
  list: () => request<StudioArticleList>('GET', '/api/studio/articles'),
  create: (article: StudioArticleUpdate) => request<StudioArticle>('POST', '/api/studio/articles', updatePayload(article)),
  get: (id: string) => request<StudioArticle>('GET', articlePath(id)),
  update: (id: string, update: StudioArticleUpdate) =>
    request<StudioArticle>('PATCH', articlePath(id), updatePayload(update)),
  remove: (id: string) => request<{ ok: true; id: string }>('DELETE', articlePath(id)),
  userArticles: () => request<StudioUserArticleList>('GET', '/api/studio/user-articles'),
  getUserArticle: (id: string) => request<StudioUserArticle>('GET', userArticlePath(id)),
  updateUserArticle: (id: string, update: StudioUserArticleUpdate) =>
    request<StudioUserArticle>('PATCH', userArticlePath(id), userArticleUpdatePayload(update)),
  removeUserArticle: (id: string) => request<{ ok: true; id: string }>('DELETE', userArticlePath(id)),
  tags: () => request<StudioTagList>('GET', '/api/studio/tags'),
  options: () => request<StudioArticleOptions>('GET', '/api/studio/article-options'),
  writers: () => request<StudioWriterList>('GET', '/api/studio/writers'),
  getWriter: (id: string) => request<StudioWriter>('GET', writerPath(id)),
  createWriter: (writer: StudioWriterInput) => request<StudioWriter>('POST', '/api/studio/writers', writer),
  updateWriter: (id: string, writer: StudioWriterInput) => request<StudioWriter>('PATCH', writerPath(id), writer),
  removeWriter: (id: string) => request<{ ok: true; id: string }>('DELETE', writerPath(id)),
  books: () => request<StudioBookList>('GET', '/api/studio/books'),
  getBook: (id: string) => request<StudioBook>('GET', bookPath(id)),
  createBook: (book: StudioBookInput) => request<StudioBook>('POST', '/api/studio/books', book),
  updateBook: (id: string, book: StudioBookUpdate) =>
    request<StudioBook>('PATCH', bookPath(id), book),
  removeBook: (id: string) => request<{ ok: true; id: string; storageDeleted: boolean | null }>('DELETE', bookPath(id)),
  music: () => request<StudioMusicList>('GET', '/api/studio/music'),
  musicOptions: () => request<StudioMusicOptions>('GET', '/api/studio/music/options'),
  getMusic: (id: string) => request<StudioMusicTrack>('GET', musicPath(id)),
  createMusic: (music: StudioMusicInput) => request<StudioMusicTrack>('POST', '/api/studio/music', music),
  updateMusic: (id: string, music: StudioMusicUpdate) =>
    request<StudioMusicTrack>('PATCH', musicPath(id), music),
  removeMusic: (id: string) => request<{ ok: true; id: string; storageDeleted: boolean | null }>('DELETE', musicPath(id)),
  forum: () => request<StudioForumPayload>('GET', '/api/studio/forum'),
  createForumCategory: (category: StudioForumCategoryInput) =>
    request<StudioForumCategory>('POST', '/api/studio/forum/categories', category),
  updateForumCategory: (id: string, category: StudioForumCategoryUpdate) =>
    request<StudioForumCategory>('PATCH', forumCategoryPath(id), category),
  removeForumCategory: (id: string) => request<{ ok: true; id: string }>('DELETE', forumCategoryPath(id)),
  getForumDiscussion: (id: string) => request<StudioForumDiscussion>('GET', forumDiscussionPath(id)),
  createForumDiscussion: (discussion: StudioForumDiscussionInput) =>
    request<StudioForumDiscussion>('POST', '/api/studio/forum/discussions', discussion),
  updateForumDiscussion: (id: string, discussion: StudioForumDiscussionUpdate) =>
    request<StudioForumDiscussion>('PATCH', forumDiscussionPath(id), discussion),
  removeForumDiscussion: (id: string) => request<{ ok: true; id: string }>('DELETE', forumDiscussionPath(id)),
  getForumReply: (id: string) => request<StudioForumReply>('GET', forumReplyPath(id)),
  createForumReply: (reply: StudioForumReplyInput) =>
    request<StudioForumReply>('POST', '/api/studio/forum/replies', reply),
  updateForumReply: (id: string, reply: StudioForumReplyUpdate) =>
    request<StudioForumReply>('PATCH', forumReplyPath(id), reply),
  removeForumReply: (id: string) => request<{ ok: true; id: string }>('DELETE', forumReplyPath(id)),
  clearForumReactions: (id: string) =>
    request<{ ok: true; replyId: string; deleted: number }>('DELETE', `${forumReplyPath(id)}/reactions`),
  uploadWriterImage: (input: ImgbbUploadInput) =>
    request<ImgbbUploadResult>('POST', '/api/studio/writers/upload', input),
  categories: () => request<StudioCategoryList>('GET', '/api/studio/categories'),
  createCategory: (category: StudioCategoryInput) =>
    request<StudioCategory>('POST', '/api/studio/categories', categoryPayload(category)),
  updateCategory: (id: string, update: StudioCategoryUpdate) =>
    request<StudioCategory>('PATCH', `/api/studio/categories/${encodeURIComponent(id)}`, categoryPayload(update)),
  translations: () => request<StudioTranslationPayload>('GET', '/api/studio/translations'),
  exportTranslations: () => request<StudioTranslationExport>('GET', '/api/studio/translations/export'),
  importTranslations: (csv: string) =>
    request<StudioTranslationWriteResult>('POST', '/api/studio/translations/import', { csv }),
  updateTranslation: (lang: StudioTranslationLanguage, rows: StudioTranslationInputRow[]) =>
    request<StudioTranslationWriteResult>('PATCH', `/api/studio/translations/${encodeURIComponent(lang)}`, { rows }),
  uploadImage: (input: ImgbbUploadInput) =>
    request<ImgbbUploadResult>('POST', '/api/studio/uploads/imgbb', input),
};
