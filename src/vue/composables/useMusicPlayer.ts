import { readonly, ref } from 'vue';
import type { Track } from '../types';

export type RepeatMode = 'off' | 'all' | 'one';

const current = ref<Track | null>(null);
const queue = ref<Track[]>([]);
const shuffleQueue = ref<Track[]>([]);
const playing = ref(false);
const buffering = ref(false);
const position = ref(0);
const duration = ref(0);
const volume = ref(0.9);
const playbackRate = ref(1);
const shuffle = ref(false);
const repeatMode = ref<RepeatMode>('off');
const sleepTimerEndsAt = ref<number | null>(null);
const sleepTimerRemaining = ref<number | null>(null);
const error = ref('');
const notice = ref('');

let audio: HTMLAudioElement | null = null;
let listenersAttached = false;
let mediaSessionAttached = false;
let lifecycleAttached = false;
let initialized = false;
let sleepTimer: number | null = null;
let pendingSeek: number | null = null;
let lastPersistAt = 0;
let shuffleIndex = -1;
let playGeneration = 0;

const STORAGE_KEY = 'nc.music.player.v1';

interface SavedPlayer {
  current?: Track | null;
  queue?: Track[];
  volume?: number;
  playbackRate?: number;
  shuffle?: boolean;
  repeatMode?: RepeatMode;
  position?: number;
  savedAt?: number;
}

function browser(): boolean { return !import.meta.env.SSR && typeof window !== 'undefined'; }
function clamp(value: number, min: number, max: number): number { return Math.min(max, Math.max(min, value)); }
function finite(value: number | undefined, fallback = 0): number { return typeof value === 'number' && Number.isFinite(value) ? value : fallback; }
function isTrack(value: unknown): value is Track {
  if (!value || typeof value !== 'object') return false;
  const track = value as Partial<Track>;
  return typeof track.id === 'string' && typeof track.audio === 'string';
}

function persist(): void {
  if (!browser()) return;
  const audiblePosition = pendingSeek ?? (audio && current.value && audio.getAttribute('src') ? finite(audio.currentTime) : position.value);
  lastPersistAt = Date.now();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      current: current.value,
      queue: queue.value,
      volume: volume.value,
      playbackRate: playbackRate.value,
      shuffle: shuffle.value,
      repeatMode: repeatMode.value,
      position: Math.max(0, finite(audiblePosition)),
      savedAt: Date.now(),
    } satisfies SavedPlayer));
  } catch { /* private browsing can disable storage */ }
}

function shuffled(tracks: Track[], currentTrack: Track | null): Track[] {
  const rest = tracks.filter((track) => track.id !== currentTrack?.id);
  for (let index = rest.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1));
    [rest[index], rest[other]] = [rest[other], rest[index]];
  }
  const loaded = currentTrack && tracks.some((track) => track.id === currentTrack.id) ? currentTrack : null;
  return loaded ? [loaded, ...rest] : rest;
}

function refreshShuffleQueue(preferred = current.value): void {
  if (!shuffle.value || !queue.value.length) {
    shuffleQueue.value = [];
    shuffleIndex = -1;
    return;
  }
  const preferredTrack = preferred && queue.value.some((track) => track.id === preferred.id) ? preferred : null;
  shuffleQueue.value = shuffled(queue.value, preferredTrack);
  shuffleIndex = preferredTrack ? 0 : -1;
}

function syncShuffleToCurrent(): void {
  if (!shuffle.value) return;
  if (!queue.value.length) { refreshShuffleQueue(); return; }
  const index = current.value ? shuffleQueue.value.findIndex((track) => track.id === current.value?.id) : -1;
  if (index >= 0) shuffleIndex = index;
  else refreshShuffleQueue();
}

function syncPlaybackState(): void {
  if (!browser() || !('mediaSession' in navigator)) return;
  try { navigator.mediaSession.playbackState = playing.value ? 'playing' : 'paused'; } catch { /* unsupported */ }
}

function syncPositionState(): void {
  if (!browser() || !('mediaSession' in navigator) || !current.value || duration.value <= 0) return;
  try {
    navigator.mediaSession.setPositionState({
      duration: duration.value,
      playbackRate: playbackRate.value,
      position: clamp(position.value, 0, duration.value),
    });
  } catch { /* position state is an enhancement */ }
}

function setMediaAction(action: MediaSessionAction, handler: MediaSessionActionHandler): void {
  try { navigator.mediaSession.setActionHandler(action, handler); } catch { /* unsupported action */ }
}

function attachMediaSession(): void {
  if (!browser() || !('mediaSession' in navigator) || mediaSessionAttached) return;
  setMediaAction('play', () => { void playMusic(); });
  setMediaAction('pause', () => pauseMusic());
  setMediaAction('previoustrack', () => stepMusic(-1));
  setMediaAction('nexttrack', () => stepMusic(1));
  setMediaAction('seekbackward', () => seekBy(-10));
  setMediaAction('seekforward', () => seekBy(10));
  setMediaAction('seekto', (details) => {
    if (typeof details.seekTime === 'number') seekMusic(details.seekTime);
  });
  setMediaAction('stop', () => closeMusicPlayer());
  mediaSessionAttached = true;
}

function syncMediaSession(track: Track | null): void {
  if (!browser() || !('mediaSession' in navigator)) return;
  attachMediaSession();
  try {
    navigator.mediaSession.metadata = track && typeof MediaMetadata !== 'undefined'
      ? new MediaMetadata({
        title: track.title,
        artist: track.artist || 'নিংশিং চে',
        album: track.album || '',
        artwork: track.image ? [{ src: track.image }] : [],
      })
      : null;
    syncPlaybackState();
    syncPositionState();
  } catch { /* metadata is an enhancement, not a playback requirement */ }
}

function applyPendingSeek(): void {
  if (!audio || pendingSeek === null || audio.readyState < audio.HAVE_CURRENT_DATA) return;
  const target = Math.max(0, pendingSeek);
  const knownDuration = audio.duration && Number.isFinite(audio.duration) ? audio.duration : duration.value;
  try {
    audio.currentTime = knownDuration > 0 ? clamp(target, 0, knownDuration) : target;
    position.value = finite(audio.currentTime, target);
    pendingSeek = null;
    persist();
    syncPositionState();
  } catch {
    // Some browsers only allow seeking after canplay; retain the target.
  }
}

function ensureAudio(): HTMLAudioElement | null {
  if (!browser()) return null;
  if (!audio) {
    audio = new Audio();
    audio.preload = 'metadata';
    audio.volume = volume.value;
    audio.playbackRate = playbackRate.value;
    audio.defaultPlaybackRate = playbackRate.value;
  }
  if (!listenersAttached && audio) {
    listenersAttached = true;
    audio.addEventListener('timeupdate', () => {
      if (pendingSeek === null) position.value = finite(audio?.currentTime);
      if (Date.now() - lastPersistAt > 5000) persist();
      syncPositionState();
    });
    audio.addEventListener('loadedmetadata', () => {
      duration.value = audio?.duration && Number.isFinite(audio.duration) ? audio.duration : current.value?.duration || 0;
      applyPendingSeek();
      syncPositionState();
    });
    audio.addEventListener('durationchange', () => {
      if (audio?.duration && Number.isFinite(audio.duration)) duration.value = audio.duration;
      applyPendingSeek();
      syncPositionState();
    });
    audio.addEventListener('play', () => {
      playing.value = true;
      error.value = '';
      syncPlaybackState();
    });
    audio.addEventListener('playing', () => {
      playing.value = true;
      buffering.value = false;
      syncPlaybackState();
    });
    audio.addEventListener('pause', () => {
      playing.value = false;
      persist();
      syncPlaybackState();
    });
    audio.addEventListener('waiting', () => { buffering.value = true; });
    audio.addEventListener('canplay', () => {
      buffering.value = false;
      applyPendingSeek();
    });
    audio.addEventListener('ratechange', () => {
      if (audio && Number.isFinite(audio.playbackRate)) playbackRate.value = clamp(audio.playbackRate, 0.25, 4);
      syncPositionState();
    });
    audio.addEventListener('ended', () => {
      playing.value = false;
      buffering.value = false;
      position.value = duration.value;
      persist();
      syncPlaybackState();
      handleEnded();
    });
    audio.addEventListener('error', () => {
      if (!audio?.getAttribute('src')) return;
      playing.value = false;
      buffering.value = false;
      error.value = 'এই গানের অডিও চালানো যায়নি। অন্য একটি গান চেষ্টা করুন।';
      syncPlaybackState();
    });
  }
  return audio;
}

async function playElement(element: HTMLAudioElement): Promise<void> {
  const generation = ++playGeneration;
  try {
    await element.play();
  } catch {
    if (generation !== playGeneration) return;
    playing.value = false;
    error.value = 'ব্রাউজার অডিও চালাতে দিল না। আবার চাপুন।';
    syncPlaybackState();
  }
}

function handleEnded(): void {
  if (repeatMode.value === 'one' && current.value) {
    void playTrack(current.value, undefined, true);
    return;
  }
  stepMusic(1, true);
}

function updateSleepTimer(): void {
  const end = sleepTimerEndsAt.value;
  if (end === null) return;
  const remaining = Math.max(0, Math.ceil((end - Date.now()) / 1000));
  sleepTimerRemaining.value = remaining;
  if (remaining <= 0) {
    audio?.pause();
    clearSleepTimer();
    notice.value = 'স্লিপ টাইমার শেষ';
  }
}

function attachLifecycle(): void {
  if (!browser() || lifecycleAttached) return;
  lifecycleAttached = true;
  window.addEventListener('pagehide', persist);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') persist();
    else updateSleepTimer();
  });
}

export function initializeMusicPlayer(): void {
  if (!browser()) return;
  ensureAudio();
  attachLifecycle();
  if (initialized) return;
  initialized = true;
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null') as SavedPlayer | null;
    if (Array.isArray(saved?.queue)) queue.value = saved.queue.filter(isTrack);
    if (saved?.current && isTrack(saved.current)) current.value = saved.current;
    if (typeof saved?.volume === 'number' && Number.isFinite(saved.volume)) volume.value = clamp(saved.volume, 0, 1);
    if (typeof saved?.playbackRate === 'number' && Number.isFinite(saved.playbackRate)) playbackRate.value = clamp(saved.playbackRate, 0.25, 4);
    shuffle.value = Boolean(saved?.shuffle);
    repeatMode.value = saved?.repeatMode === 'all' || saved?.repeatMode === 'one' ? saved.repeatMode : 'off';
    if (audio) {
      audio.volume = volume.value;
      audio.playbackRate = playbackRate.value;
      audio.defaultPlaybackRate = playbackRate.value;
    }
    if (current.value) {
      duration.value = current.value.duration || 0;
      const savedPosition = Math.max(0, finite(saved?.position));
      position.value = savedPosition;
      pendingSeek = savedPosition > 0 ? savedPosition : null;
      if (audio && current.value.audio) {
        audio.src = current.value.audio;
        audio.load();
      }
    }
    refreshShuffleQueue();
    syncMediaSession(current.value);
  } catch { /* a malformed old preference should not block the catalogue */ }
}

export function setMusicQueue(tracks: Track[]): void {
  const next = tracks.filter(isTrack);
  const changed = next.length !== queue.value.length || next.some((track, index) => track.id !== queue.value[index]?.id);
  queue.value = [...next];
  if (changed || (shuffle.value && !shuffleQueue.value.length)) refreshShuffleQueue();
  else syncShuffleToCurrent();
  persist();
}

export async function playTrack(track: Track, tracks?: Track[], restart = false): Promise<void> {
  initializeMusicPlayer();
  if (!browser()) return;
  if (tracks) setMusicQueue(tracks);
  if (!track.audio) { error.value = 'এই গানের অডিও ফাইল নেই।'; return; }
  const element = ensureAudio();
  if (!element) return;
  error.value = ''; notice.value = '';

  const sourceChanged = current.value?.id !== track.id || element.getAttribute('src') !== track.audio;
  const sameTrack = current.value?.id === track.id && !sourceChanged;
  if (sameTrack && !restart) {
    if (element.paused) await playMusic();
    else pauseMusic();
    return;
  }

  playGeneration += 1;
  current.value = track;
  duration.value = track.duration || 0;
  position.value = 0;
  pendingSeek = null;
  syncShuffleToCurrent();
  if (sourceChanged || restart || !element.getAttribute('src')) {
    element.src = track.audio;
    element.load();
  }
  element.volume = volume.value;
  element.playbackRate = playbackRate.value;
  element.defaultPlaybackRate = playbackRate.value;
  persist();
  syncMediaSession(track);
  await playElement(element);
}

export async function playMusic(): Promise<void> {
  initializeMusicPlayer();
  const element = ensureAudio();
  if (!element) return;
  if (!current.value) {
    if (queue.value[0]) await playTrack(queue.value[0]);
    else error.value = 'একটি গান বেছে নিন।';
    return;
  }
  if (!element.getAttribute('src') && current.value.audio) {
    element.src = current.value.audio;
    element.load();
  }
  if (element.paused) await playElement(element);
  else syncPlaybackState();
}

export function pauseMusic(): void {
  playGeneration += 1;
  audio?.pause();
  playing.value = false;
  syncPlaybackState();
}

export async function toggleMusic(): Promise<void> {
  const element = ensureAudio();
  if (element && !element.paused) pauseMusic();
  else await playMusic();
}

export function stepMusic(delta: number, automatic = false): void {
  initializeMusicPlayer();
  if (!queue.value.length || !Number.isFinite(delta) || delta === 0) return;
  if (!automatic && delta < 0 && position.value > 3) { seekMusic(0); return; }
  if (automatic && repeatMode.value === 'one' && current.value) {
    void playTrack(current.value, undefined, true);
    return;
  }

  if (shuffle.value && !shuffleQueue.value.length) refreshShuffleQueue();
  let list = shuffle.value && shuffleQueue.value.length ? shuffleQueue.value : queue.value;
  let index = current.value ? list.findIndex((item) => item.id === current.value?.id) : -1;
  if (shuffle.value && list === shuffleQueue.value && shuffleIndex >= 0) index = shuffleIndex;
  if (automatic && repeatMode.value === 'off' && index < 0) {
    playing.value = false;
    buffering.value = false;
    persist();
    syncPlaybackState();
    return;
  }

  let nextIndex = index < 0 ? (delta > 0 ? 0 : list.length - 1) : index + delta;
  const outside = nextIndex < 0 || nextIndex >= list.length;
  if (outside) {
    if (automatic && repeatMode.value === 'off') {
      playing.value = false;
      buffering.value = false;
      persist();
      syncPlaybackState();
      return;
    }
    if (automatic && repeatMode.value === 'all' && shuffle.value) {
      // Start a fresh shuffled cycle, preferring a track other than the one that ended.
      refreshShuffleQueue(null);
      list = shuffleQueue.value;
      const freshIndex = list.findIndex((item) => item.id !== current.value?.id);
      nextIndex = freshIndex >= 0 ? freshIndex : 0;
    } else {
      nextIndex = ((nextIndex % list.length) + list.length) % list.length;
    }
  }

  let next = list[nextIndex];
  if (!next) return;
  if (next.id === current.value?.id && list.length > 1) {
    const alternative = list.findIndex((item, itemIndex) => itemIndex !== nextIndex && item.id !== current.value?.id);
    if (alternative >= 0) { nextIndex = alternative; next = list[alternative]; }
  }
  if (shuffle.value && list === shuffleQueue.value) shuffleIndex = nextIndex;
  if (next.id === current.value?.id) void playTrack(next, undefined, true);
  else void playTrack(next);
}

export function restartCurrent(): void {
  if (current.value) void playTrack(current.value, undefined, true);
}

export function seekMusic(value: number): void {
  const element = ensureAudio();
  if (!element || !current.value?.audio || !Number.isFinite(value)) return;
  if (!element.getAttribute('src')) {
    element.src = current.value.audio;
    element.load();
  }
  const elementDuration = element.duration && Number.isFinite(element.duration) ? element.duration : 0;
  const knownDuration = elementDuration || duration.value;
  const next = knownDuration > 0 ? clamp(value, 0, knownDuration) : Math.max(0, value);
  position.value = next;
  if (element.readyState < element.HAVE_CURRENT_DATA || knownDuration <= 0) {
    pendingSeek = next;
    persist();
    return;
  }
  try {
    element.currentTime = next;
    pendingSeek = null;
    persist();
    syncPositionState();
  } catch { pendingSeek = next; }
}

export function seekBy(delta: number): void {
  const element = ensureAudio();
  const start = element && !element.paused ? element.currentTime : position.value;
  seekMusic(start + delta);
}

export function changeMusicVolume(value: number): void {
  if (!Number.isFinite(value)) return;
  volume.value = clamp(value, 0, 1);
  const element = ensureAudio();
  if (element) element.volume = volume.value;
  persist();
}

export function setPlaybackRate(value: number): void {
  if (!Number.isFinite(value)) return;
  playbackRate.value = clamp(value, 0.25, 4);
  const element = ensureAudio();
  if (element) {
    element.playbackRate = playbackRate.value;
    element.defaultPlaybackRate = playbackRate.value;
  }
  persist();
  syncPositionState();
}

export function toggleShuffle(): void {
  shuffle.value = !shuffle.value;
  refreshShuffleQueue();
  persist();
}

export function cycleRepeat(): void {
  repeatMode.value = repeatMode.value === 'off' ? 'all' : repeatMode.value === 'all' ? 'one' : 'off';
  persist();
}

export function clearSleepTimer(): void {
  if (sleepTimer !== null && browser()) window.clearInterval(sleepTimer);
  sleepTimer = null;
  sleepTimerEndsAt.value = null;
  sleepTimerRemaining.value = null;
  notice.value = '';
}

export function setSleepTimer(minutes: number | null): void {
  clearSleepTimer();
  if (!browser()) return;
  const value = Number(minutes);
  if (!Number.isFinite(value) || value <= 0) { notice.value = 'স্লিপ টাইমার বন্ধ'; return; }
  const end = Date.now() + value * 60_000;
  sleepTimerEndsAt.value = end;
  sleepTimerRemaining.value = Math.ceil(value * 60);
  notice.value = `${value} মিনিটের স্লিপ টাইমার চালু হয়েছে`;
  updateSleepTimer();
  sleepTimer = window.setInterval(updateSleepTimer, 1000);
}

export function closeMusicPlayer(): void {
  playGeneration += 1;
  clearSleepTimer();
  audio?.pause();
  if (audio) {
    audio.removeAttribute('src');
    audio.load();
  }
  current.value = null;
  shuffleQueue.value = [];
  shuffleIndex = -1;
  playing.value = false;
  buffering.value = false;
  position.value = 0;
  duration.value = 0;
  pendingSeek = null;
  error.value = ''; notice.value = '';
  syncMediaSession(null);
  persist();
}

export function useMusicPlayer() {
  return {
    current: readonly(current), queue: readonly(queue), playing: readonly(playing), buffering: readonly(buffering),
    position: readonly(position), duration: readonly(duration), volume: readonly(volume), playbackRate: readonly(playbackRate),
    shuffle: readonly(shuffle), repeatMode: readonly(repeatMode), sleepTimerEndsAt: readonly(sleepTimerEndsAt),
    sleepTimerRemaining: readonly(sleepTimerRemaining), error: readonly(error), notice: readonly(notice),
    playTrack, playMusic, pauseMusic, toggleMusic, stepMusic, restartCurrent, seekMusic, seekBy, changeMusicVolume, setPlaybackRate,
    toggleShuffle, cycleRepeat, setSleepTimer, clearSleepTimer, closeMusicPlayer, setMusicQueue,
  };
}

export function formatMusicTime(seconds: number): string {
  const safe = Math.max(0, finite(seconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  return hours
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
    : `${minutes}:${String(secs).padStart(2, '0')}`;
}
