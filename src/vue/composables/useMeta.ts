import { watchEffect } from 'vue';
import { recordMeta } from '../ssr-state';
import {
  DEFAULT_DESCRIPTION,
  DEFAULT_LOCALE,
  DEFAULT_TITLE,
  SITE_NAME,
  absoluteImageUrl,
  absoluteUrl,
  socialMetadataEnabled,
} from '../../meta';

/**
 * Titles, descriptions and social metadata per page.
 *
 * On the server the same call fills the document head that is sent with the
 * markup, so a crawler — or a Facebook/Twitter crawler — sees the page's own
 * title instead of the site default. In the browser it updates the live head
 * as routes change.
 */
export interface Meta {
  title: string;
  /** Optional share-card title; defaults to the document title. */
  socialTitle?: string;
  description?: string;
  image?: string;
  path?: string;
  type?: 'website' | 'article';
  publishedTime?: string;
  noindex?: boolean;
}

function resolveHeadOf(meta: Meta) {
  const title = !meta.title ? DEFAULT_TITLE
    : meta.title.includes(SITE_NAME) ? meta.title
    : `${meta.title} | ${SITE_NAME}`;
  const socialTitle = meta.socialTitle || title;
  return {
    title,
    socialTitle,
    description: meta.description || (meta.path && meta.path !== '/' && meta.title ? `${meta.title} — ${SITE_NAME}` : DEFAULT_DESCRIPTION),
    canonical: absoluteUrl(meta.path),
    type: meta.type ?? 'website',
    image: absoluteImageUrl(meta.image),
    publishedTime: meta.publishedTime,
    noindex: meta.noindex,
  };
}

function setMeta(selector: string, attr: 'content' | 'href', value: string): void {
  let node = document.head.querySelector<HTMLMetaElement | HTMLLinkElement>(selector);
  if (!node) {
    node = document.createElement(selector.startsWith('link') ? 'link' : 'meta');
    const name = /(?:name|property)="([^"]+)"/.exec(selector)?.[1];
    const rel = /rel="([^"]+)"/.exec(selector)?.[1];
    if (rel) node.setAttribute('rel', rel);
    else if (name) node.setAttribute(selector.includes('property=') ? 'property' : 'name', name);
    document.head.appendChild(node);
  }
  node.setAttribute(attr, value);
}

function removeSocialMeta(): void {
  document.head
    .querySelectorAll('meta[property^="og:"], meta[property^="fb:"], meta[property^="article:"], meta[name^="twitter:"]')
    .forEach((node) => node.remove());
}

export function useMeta(source: () => Meta): void {
  if (import.meta.env.SSR) {
    // Registered, not evaluated: on the server the data behind the title may
    // still be loading, so the head is resolved after the tree has rendered.
    recordMeta(() => resolveHeadOf(source()));
    return;
  }

  watchEffect(() => {
    const head = resolveHeadOf(source());

    document.title = head.title;
    setMeta('meta[name="description"]', 'content', head.description);
    setMeta('link[rel="canonical"]', 'href', head.canonical);

    if (!socialMetadataEnabled(head.canonical)) {
      // Do not leave share cards behind when navigating from a public page to
      // a private dashboard.
      removeSocialMeta();
    } else {
      const image = absoluteImageUrl(head.image);
      const socialTitle = head.socialTitle || head.title;
      setMeta('meta[property="og:title"]', 'content', socialTitle);
      setMeta('meta[property="og:description"]', 'content', head.description);
      setMeta('meta[property="og:type"]', 'content', head.type);
      setMeta('meta[property="og:url"]', 'content', head.canonical);
      setMeta('meta[property="og:site_name"]', 'content', SITE_NAME);
      setMeta('meta[property="og:locale"]', 'content', DEFAULT_LOCALE);
      setMeta('meta[property="og:image"]', 'content', image);
      setMeta('meta[property="og:image:secure_url"]', 'content', image);
      setMeta('meta[property="og:image:alt"]', 'content', head.title);
      setMeta('meta[name="twitter:card"]', 'content', 'summary_large_image');
      setMeta('meta[name="twitter:title"]', 'content', socialTitle);
      setMeta('meta[name="twitter:description"]', 'content', head.description);
      setMeta('meta[name="twitter:image"]', 'content', image);
      setMeta('meta[name="twitter:image:alt"]', 'content', head.title);
      if (head.publishedTime) {
        setMeta('meta[property="article:published_time"]', 'content', head.publishedTime);
      } else {
        document.head.querySelector('meta[property="article:published_time"]')?.remove();
      }
    }

    if (head.noindex) {
      setMeta('meta[name="robots"]', 'content', 'noindex, nofollow');
    } else {
      // A client-side visit from a public page must not inherit a private
      // page's noindex directive (or vice versa).
      document.head.querySelector('meta[name="robots"]')?.remove();
    }
  });
}
