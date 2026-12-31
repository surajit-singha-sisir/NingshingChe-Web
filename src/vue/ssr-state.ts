import { DEFAULT_DESCRIPTION, DEFAULT_TITLE, absoluteUrl } from '../meta';

/**
 * Per-render scratch space for server-side rendering.
 *
 * Vite's SSR module graph is cached between requests, so anything mutable at
 * module scope would leak from one visitor into the next. `beginRender()` gives
 * each request a fresh context; `endRender()` hands it back and clears it, so a
 * title or a cached response can never belong to the previous page.
 */
export interface Head {
  title: string;
  /** Optional share-card title; defaults to the document title. */
  socialTitle?: string;
  description: string;
  canonical: string;
  type: 'website' | 'article';
  image?: string;
  publishedTime?: string;
  /** Search results and private dashboard pages stay out of the index. */
  noindex?: boolean;
}

export interface RenderContext {
  head: Head;
  /** Responses collected while rendering, replayed on the client for hydration. */
  responses: Map<string, unknown>;
  /**
   * The `useMeta` sources seen during this render, in component order. They are
   * evaluated after the tree has rendered, not during it: a page's title comes
   * from data that only exists once its prefetch has resolved.
   */
  metas: Array<() => Head>;
}

let current: RenderContext | null = null;

export function beginRender(): void {
  current = {
    head: {
      title: DEFAULT_TITLE,
      description: DEFAULT_DESCRIPTION,
      canonical: absoluteUrl(),
      type: 'website',
    },
    responses: new Map(),
    metas: [],
  };
}

export function endRender(): RenderContext {
  const context = current ?? {
    head: {
      title: DEFAULT_TITLE,
      description: DEFAULT_DESCRIPTION,
      canonical: absoluteUrl(),
      type: 'website',
    },
    responses: new Map(),
    metas: [],
  };
  current = null;
  return context;
}

export function recordMeta(source: () => Head): void {
  current?.metas.push(source);
}

/**
 * Pick the head of the page that actually rendered: the last source registered
 * is the route component, since parents register before their children.
 */
export function resolveHead(): Head {
  if (!current) return { title: '', description: '', canonical: absoluteUrl(), type: 'website' };
  for (const source of [...current.metas].reverse()) {
    try {
      const head = source();
      if (head.title) return { ...head, description: head.description || DEFAULT_DESCRIPTION };
    } catch {
      /* a source that throws must not break the render */
    }
  }
  return current.head;
}

export function recordResponse(key: string, value: unknown): void {
  current?.responses.set(key, value);
}

export const isRendering = (): boolean => current !== null;
