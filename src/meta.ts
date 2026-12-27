export const ORIGIN = 'https://ningshingche.com';
export const SITE_NAME = 'নিংশিং চে';
export const DEFAULT_TITLE = 'নিংশিং চে — বিষ্ণুপ্রিয়া মণিপুরি তথ্যকোষ';
export const DEFAULT_DESCRIPTION =
  'ইমার ঠারে বিষ্ণুপ্রিয়া মণিপুরি সাহিত্য, সংস্কৃতি, ইতিহাস চর্চার অনলাইন প্লাটফর্ম নিংশিং চে';
export const DEFAULT_IMAGE = 'https://surajit-singha-sisir.github.io/NingshingCheNew/NingshingChe-Logo.png';
export const DEFAULT_LOCALE = 'bn_BD';

export function absoluteUrl(path = '/'): string {
  try {
    return new URL(path, `${ORIGIN}/`).href;
  } catch {
    return `${ORIGIN}/`;
  }
}

export function absoluteImageUrl(image?: string): string {
  if (!image) return DEFAULT_IMAGE;
  try {
    const url = new URL(image, `${ORIGIN}/`);
    return url.protocol === 'https:' ? url.href : DEFAULT_IMAGE;
  } catch {
    return DEFAULT_IMAGE;
  }
}

export function textExcerpt(value: unknown, max = 180): string {
  const text = String(value ?? '')
    .replace(/<\s*(script|style)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
  const chars = Array.from(text);
  return chars.length > max ? `${chars.slice(0, max - 1).join('').trim()}…` : text;
}

/**
 * Dashboard and console URLs are private workspace pages, not shareable
 * public documents. Other account/authentication pages keep their metadata.
 */
const DASHBOARD_PATH = /^(?:my-dashboard|admin|dashboard|add-music|add-book)(?:\/|$)/;

export function socialMetadataEnabled(canonical: string): boolean {
  try {
    const pathname = new URL(canonical, ORIGIN).pathname;
    return !DASHBOARD_PATH.test(pathname.replace(/^\/+/, ''));
  } catch {
    return true;
  }
}
