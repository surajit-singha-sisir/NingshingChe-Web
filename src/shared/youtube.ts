export interface YouTubeVideo {
  id: string;
  url: string;
  embedUrl: string;
  thumbnailUrl: string;
}

const YOUTUBE_ID = /^[\w-]{6,20}$/;

/**
 * Parse only YouTube video URLs. The original URL is retained for display;
 * embeds always use YouTube's privacy-enhanced HTTPS host.
 */
export function parseYouTubeUrl(value: string): YouTubeVideo | null {
  const clean = value.trim();
  if (!clean) return null;
  try {
    const url = new URL(clean);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    let id = '';

    if (host === 'youtu.be') {
      id = url.pathname.split('/').filter(Boolean)[0] || '';
    } else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      const pathMatch = /^\/(?:embed|shorts|live|v)\/([^/]+)/.exec(url.pathname);
      id = pathMatch?.[1] || url.searchParams.get('v') || '';
    } else {
      return null;
    }

    if (!YOUTUBE_ID.test(id)) return null;
    const encodedId = encodeURIComponent(id);
    return {
      id,
      url: clean,
      embedUrl: `https://www.youtube-nocookie.com/embed/${encodedId}`,
      thumbnailUrl: `https://i.ytimg.com/vi/${encodedId}/hqdefault.jpg`,
    };
  } catch {
    return null;
  }
}

