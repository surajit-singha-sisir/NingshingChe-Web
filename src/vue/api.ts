import { recordResponse } from './ssr-state';
import type {
  ArticleDetail, ArticleList, AuthorProfile, Book, Comment, ForumPayload, GalleryItem, HomePayload,
  IssueSummary, Topic, Track, VideoItem,
} from './types';

/**
 * This module's public reads go through /api. There is no Supabase service key
 * in this bundle: the server holds it and applies public filters before
 * touching a row.
 */
const BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? '';

/**
 * Server-side rendering asks the API router directly — same handler the Vercel
 * function uses, no loop back over HTTP to ourselves. `api.ts` never imports the
 * server: the transport is injected by src/entry-server.ts, so the browser
 * bundle cannot accidentally grow a copy of the service-key code.
 */
export type ServerTransport = (request: { method: string; path: string }) => Promise<{ status: number; body: unknown }>;

let transport: ServerTransport | null = null;

export function setServerTransport(next: ServerTransport | null): void {
  transport = next;
}

/**
 * Everything the server already fetched, keyed by request path. The client
 * replays it once during hydration and then forgets it, so the first paint in
 * the browser is the markup the server sent — no skeleton flash, no double read.
 */
const hydration = new Map<string, unknown>();

export function hydrate(entries: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(entries ?? {})) hydration.set(key, value);
}

export class ApiError extends Error {
  constructor(readonly status: number, message: string, readonly code = 'error') {
    super(message);
    this.name = 'ApiError';
  }
}

type Query = Record<string, string | number | undefined | null>;

function url(path: string, params?: Query): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `${path}?${query}` : path;
}

async function request<T>(method: 'GET' | 'POST', path: string, options: { params?: Query; body?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = { accept: 'application/json' };
  if (options.body !== undefined) headers['content-type'] = 'application/json';

  const target = url(path, options.params);

  if (method === 'GET') {
    const replayed = hydration.get(target);
    if (replayed !== undefined) {
      hydration.delete(target);
      return replayed as T;
    }
  }

  // Rendering on the server: the router answers in-process, and the response is
  // recorded so the browser can hydrate from it instead of refetching.
  if (transport && method === 'GET') {
    const result = await transport({ method, path: target });
    if (result.status >= 400) {
      const payload = result.body as { error?: { message?: string; code?: string } } | null;
      throw new ApiError(result.status, payload?.error?.message || `Request failed (${result.status}).`, payload?.error?.code || 'error');
    }
    recordResponse(target, result.body);
    return result.body as T;
  }

  // The prerendered copy on the static host has no API behind it. Rather than
  // firing requests that can only 404, secondary reads (comments, related links)
  // say so quietly — the page they are on is already complete.
  if (!BASE && import.meta.env.VITE_STATIC_HOST === '1') {
    throw new ApiError(0, 'This copy of the site has no API; open ningshingche.com for live data.', 'offline');
  }

  let response: Response;
  try {
    response = await fetch(BASE ? `${BASE}${target}` : target, {
      method,
      headers,
      credentials: 'same-origin',
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError(0, 'The server could not be reached. Check your connection.', 'network');
  }

  if (response.status === 204) return undefined as T;
  const payload = (await response.json().catch(() => null)) as
    | { error?: { message?: string; code?: string } }
    | null;

  if (!response.ok) {
    const message = payload?.error?.message || `Request failed (${response.status}).`;
    throw new ApiError(response.status, message, payload?.error?.code || 'error');
  }
  return payload as T;
}

/**
 * A promise that already knows its answer. When the server rendered this page it
 * left the response behind; handing it back synchronously is what makes the
 * first client render identical to the markup that is already on screen.
 */
export type Loaded<T> = Promise<T> & { immediate?: { value: T } };

/** Resolve a value with the same hydration hint as an API response. */
export function resolvedLoaded<T>(value: T): Loaded<T> {
  const pending = Promise.resolve(value) as Loaded<T>;
  pending.immediate = { value };
  return pending;
}

/** Keep all responses in a tuple immediately available during hydration. */
export function allLoaded<T extends unknown[]>(
  tasks: { [K in keyof T]: Loaded<T[K]> },
): Promise<T> & { immediate?: { value: T } } {
  const pending = Promise.all(tasks) as Promise<T> & { immediate?: { value: T } };
  if (tasks.every((task) => task.immediate)) {
    pending.immediate = { value: tasks.map((task) => task.immediate!.value) as T };
  }
  return pending;
}

/** Map a loaded result without losing its hydration hint. */
export function mapLoaded<T, R>(
  pending: Promise<T> & { immediate?: { value: T } },
  map: (value: T) => R,
): Promise<R> & { immediate?: { value: R } } {
  const result = pending.then(map) as Promise<R> & { immediate?: { value: R } };
  if (pending.immediate) result.immediate = { value: map(pending.immediate.value) };
  return result;
}

export const get = <T>(path: string, params?: Query): Loaded<T> => {
  const target = url(path, params);
  const cached = hydration.get(target);
  if (cached !== undefined) {
    hydration.delete(target);
    const ready = Promise.resolve(cached as T) as Loaded<T>;
    ready.immediate = { value: cached as T };
    return ready;
  }
  return request<T>('GET', path, { params }) as Loaded<T>;
};
export const post = <T>(path: string, body?: unknown) =>
  request<T>('POST', path, { body });

export const api = {
  home: () => get<HomePayload>('/api/public/home'),
  articles: (params: { category?: string; tag?: string; author?: string; q?: string; page?: number; limit?: number; year?: number }) =>
    get<ArticleList>('/api/public/articles', params),
  article: (slug: string) => get<ArticleDetail>(`/api/public/article/${encodeURIComponent(slug)}`),
  authors: () => get<AuthorProfile[]>('/api/public/authors'),
  books: () => get<Book[]>('/api/public/books'),
  galleries: () => get<GalleryItem[]>('/api/public/galleries'),
  videos: () => get<VideoItem[]>('/api/public/videos'),
  issues: () => get<IssueSummary[]>('/api/public/issues'),
  music: (limit = 100) => get<Track[]>('/api/public/music', { limit }),
  forum: () => get<ForumPayload>('/api/public/forum'),
  topic: (id: string) => get<Topic>(`/api/public/topic/${encodeURIComponent(id)}`),
  comments: (blogId: string) => get<Comment[]>('/api/public/comments', { blogId }),
};
