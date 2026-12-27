import { readonly, ref } from 'vue';
import type { Track } from '../types';

const current = ref<Track | null>(null);
const queue = ref<Track[]>([]);
const playing = ref(false);
const position = ref(0);
const duration = ref(0);
const volume = ref(0.9);
const error = ref('');
const initialized = ref(false);

let audio: HTMLAudioElement | null = null;
let listenersAttached = false;
const STORAGE_KEY = 'nc.music.player.v1';

function browser(): boolean { return !import.meta.env.SSR && typeof window !== 'undefined'; }

function persist(): void {
  if (!browser()) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      current: current.value,
      queue: queue.value,
      volume: volume.value,
    }));
  } catch { /* private browsing can disable storage */ }
}

function ensureAudio(): HTMLAudioElement | null {
  if (!browser()) return null;
  if (!audio) {
    audio = new Audio();
    audio.preload = 'metadata';
    audio.volume = volume.value;
  }
  if (!listenersAttached && audio) {
    listenersAttached = true;
    audio.addEventListener('timeupdate', () => { position.value = audio?.currentTime || 0; });
    audio.addEventListener('loadedmetadata', () => { duration.value = audio?.duration && Number.isFinite(audio.duration) ? audio.duration : current.value?.duration || 0; });
    audio.addEventListener('play', () => { playing.value = true; error.value = ''; });
    audio.addEventListener('pause', () => { playing.value = false; });
    audio.addEventListener('ended', () => { playing.value = false; stepMusic(1); });
    audio.addEventListener('error', () => {
      playing.value = false;
      error.value = 'এই গানের অডিও চালানো যায়নি। অন্য একটি গান চেষ্টা করুন।';
    });
  }
  return audio;
}

export function initializeMusicPlayer(): void {
  if (!browser()) return;
  ensureAudio();
  if (initialized.value) return;
  initialized.value = true;
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null') as { current?: Track | null; queue?: Track[]; volume?: number } | null;
    if (saved?.queue?.length) queue.value = saved.queue;
    if (saved?.current) current.value = saved.current;
    if (typeof saved?.volume === 'number') volume.value = Math.min(1, Math.max(0, saved.volume));
    if (audio) audio.volume = volume.value;
    if (current.value) {
      duration.value = current.value.duration || 0;
      // Restore the source as well as the metadata. Otherwise the saved track
      // looks ready in the UI but the audio element still has no source.
      if (audio && current.value.audio) audio.src = current.value.audio;
      audio?.load();
    }
  } catch { /* a malformed old preference should not block the catalogue */ }
}

export function setMusicQueue(tracks: Track[]): void {
  queue.value = [...tracks];
  persist();
}

export async function playTrack(track: Track, tracks?: Track[]): Promise<void> {
  if (!browser()) return;
  if (tracks) setMusicQueue(tracks);
  const element = ensureAudio();
  if (!element) return;
  error.value = '';
  if (current.value?.id === track.id && element.src) {
    if (element.paused) {
      try { await element.play(); } catch { playing.value = false; error.value = 'ব্রাউজার অডিও চালাতে দিল না। আবার চাপুন।'; }
    } else element.pause();
    return;
  }
  current.value = track;
  duration.value = track.duration || 0;
  position.value = 0;
  element.src = track.audio;
  element.volume = volume.value;
  element.load();
  persist();
  try { await element.play(); } catch { playing.value = false; error.value = 'অডিও চালানো যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'; }
}

export async function toggleMusic(): Promise<void> {
  const element = ensureAudio();
  if (!element || !current.value) {
    if (queue.value[0]) await playTrack(queue.value[0]);
    return;
  }
  if (element.paused) {
    try { await element.play(); } catch { error.value = 'অডিও চালানো যায়নি।'; }
  } else element.pause();
}

export function stepMusic(delta: number): void {
  if (!queue.value.length) return;
  const index = current.value ? queue.value.findIndex((item) => item.id === current.value?.id) : -1;
  const next = queue.value[(index + delta + queue.value.length) % queue.value.length];
  if (next) void playTrack(next);
}

export function seekMusic(value: number): void {
  const element = ensureAudio();
  if (!element || !Number.isFinite(value)) return;
  element.currentTime = value;
  position.value = value;
}

export function changeMusicVolume(value: number): void {
  volume.value = Math.min(1, Math.max(0, value));
  const element = ensureAudio();
  if (element) element.volume = volume.value;
  persist();
}

export function closeMusicPlayer(): void {
  audio?.pause();
  if (audio) audio.removeAttribute('src');
  current.value = null;
  playing.value = false;
  position.value = 0;
  duration.value = 0;
  persist();
}

export function useMusicPlayer() {
  return {
    current: readonly(current), queue: readonly(queue), playing: readonly(playing),
    position: readonly(position), duration: readonly(duration), volume: readonly(volume), error: readonly(error),
    playTrack, toggleMusic, stepMusic, seekMusic, changeMusicVolume, closeMusicPlayer, setMusicQueue,
  };
}

export function formatMusicTime(seconds: number): string {
  const safe = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  return `${Math.floor(safe / 60)}:${String(Math.floor(safe % 60)).padStart(2, '0')}`;
}
