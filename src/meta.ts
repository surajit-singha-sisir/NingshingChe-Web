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
