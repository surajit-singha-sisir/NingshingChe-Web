import { ApiError } from './api';
import type { StudioArticle, StudioArticleList, StudioArticleUpdate } from './types';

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

type StudioMethod = 'GET' | 'PATCH' | 'DELETE';

async function request<T>(method: StudioMethod, path: string, body?: StudioArticleUpdate): Promise<T> {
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

const databaseFields: Record<keyof StudioArticleUpdate, string> = {
  title: 'title',
  subtitle: 'sub_title',
  image: 'image',
  content: 'content',
  category: 'category_title',
  categorySlug: 'category_slug',
  author: 'author_name',
  authorImage: 'author_image',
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

export const studioApi = {
  list: () => request<StudioArticleList>('GET', '/api/studio/articles'),
  get: (id: string) => request<StudioArticle>('GET', articlePath(id)),
  update: (id: string, update: StudioArticleUpdate) =>
    request<StudioArticle>('PATCH', articlePath(id), updatePayload(update)),
  remove: (id: string) => request<{ ok: true; id: string }>('DELETE', articlePath(id)),
};
