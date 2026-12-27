import type { Track } from '../types';

const KEY = 'nc.music.offline.v1';
const CACHE_NAME = 'nc-music-audio-v1';
function browser(): boolean { return !import.meta.env.SSR && typeof window !== 'undefined'; }
function ids(): string[] {
  if (!browser()) return [];
  try {
    const value = JSON.parse(localStorage.getItem(KEY) || '[]') as unknown;
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
  } catch { return []; }
}
function save(value: string[]): void {
  if (!browser()) return;
  try { localStorage.setItem(KEY, JSON.stringify(value)); } catch { /* private mode */ }
}
export function cachedTrackIds(): string[] { return ids(); }
export function isTrackCached(id: string): boolean { return ids().includes(id); }
export async function cacheTrack(track: Track): Promise<void> {
  if (!browser() || !track.audio) throw new Error('এই গানের ফাইল পাওয়া যায়নি।');
  if (!('caches' in window)) throw new Error('এই ব্রাউজার অফলাইন ক্যাশ সমর্থন করে না।');
  const response = await fetch(track.audio, { mode: 'no-cors' });
  if (!response.ok && response.type !== 'opaque') throw new Error('গানের ফাইল ডাউনলোড করা যায়নি।');
  const cache = await caches.open(CACHE_NAME);
  await cache.put(track.audio, response);
  save([...new Set([...ids(), track.id])]);
}
export async function removeCachedTrack(track: Track): Promise<void> {
  if (browser() && 'caches' in window && track.audio) {
    const cache = await caches.open(CACHE_NAME);
    await cache.delete(track.audio);
  }
  save(ids().filter((trackId) => trackId !== track.id));
}
