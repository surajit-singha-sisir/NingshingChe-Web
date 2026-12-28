<script setup lang="ts">
import { computed } from 'vue';
import { formatMusicTime, useMusicPlayer } from '../composables/useMusicPlayer';
import { img } from '../../utils';
import type { Track } from '../types';

const props = withDefaults(defineProps<{
  track: Track;
  tracks?: Track[];
  loved?: boolean;
  showDownload?: boolean;
  cached?: boolean;
}>(), {
  tracks: undefined,
  loved: false,
  showDownload: false,
  cached: false,
});
const emit = defineEmits<{ love: [track: Track]; download: [track: Track] }>();
const player = useMusicPlayer();
const active = computed(() => player.current.value?.id === props.track.id);

function play(): void {
  void player.playTrack(props.track, props.tracks);
}
</script>

<template>
  <article class="cassette-card group h-full" :class="active ? 'is-active' : ''">
    <div class="cassette-shell">
      <div class="cassette-label">
        <img v-if="track.image" class="cassette-cover" :src="img(track.image, 240)" :alt="track.title" loading="lazy" width="64" height="64" />
        <span v-else class="cassette-cover cassette-cover-fallback" aria-hidden="true"><i class="fa-solid fa-music"></i></span>
        <div class="cassette-copy">
          <span class="cassette-kicker">Ningshing Che · Side A</span>
          <p class="cassette-title" :title="track.title">{{ track.title }}</p>
          <p class="cassette-artist">{{ track.artist || 'অজানা শিল্পী' }}</p>
        </div>
      </div>

      <div class="cassette-window" aria-hidden="true">
        <span class="cassette-reel"></span>
        <span class="cassette-tape"></span>
        <span class="cassette-reel"></span>
      </div>
      <div class="cassette-meta">
        <span>{{ track.album || track.genre || 'সাংস্কৃতিক অ্যালবাম' }}</span>
        <span>{{ formatMusicTime(track.duration) }}</span>
      </div>
    </div>

    <div class="cassette-controls">
      <button type="button" class="cassette-control cassette-play" :aria-label="`${track.title} ${active && player.playing.value ? 'বিরতি' : 'চালান'}`" @click="play">
        <i :class="active && player.playing.value ? 'fa-solid fa-pause' : 'fa-solid fa-play'" aria-hidden="true"></i>
        <span>{{ active && player.playing.value ? 'বিরতি' : 'চালান' }}</span>
      </button>
      <button v-if="showDownload" type="button" class="cassette-control cassette-icon" :class="cached ? 'is-cached' : ''" :aria-label="cached ? 'অফলাইনের জন্য ডাউনলোড করা' : 'অফলাইনের জন্য ডাউনলোড'" @click="emit('download', track)">
        <i :class="cached ? 'fa-solid fa-circle-check' : 'fa-solid fa-download'" aria-hidden="true"></i>
      </button>
      <button type="button" class="cassette-control cassette-icon" :class="loved ? 'is-loved' : ''" :aria-label="loved ? 'পছন্দ সরান' : 'পছন্দ করুন'" :aria-pressed="loved" @click="emit('love', track)">
        <i :class="loved ? 'fa-solid fa-heart' : 'fa-regular fa-heart'" aria-hidden="true"></i>
      </button>
    </div>
  </article>
</template>

<style scoped>
.cassette-card {
  width: 100%;
  max-width: 280px;
  min-width: 0;
  container-name: cassette;
  container-type: inline-size;
  margin-inline: auto;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 16px;
  background: var(--surface);
  transition: border-color 180ms ease, transform 180ms ease;
}
.cassette-card:hover,
.cassette-card.is-active {
  border-color: var(--brand);
}
.cassette-shell {
  display: flex;
  aspect-ratio: 3 / 2;
  flex-direction: column;
  margin: 10px;
  padding: 12px;
  overflow: hidden;
  border: 1px solid #5d4637;
  border-radius: 12px;
  background: linear-gradient(145deg, #49352b 0%, #251e1b 58%, #171616 100%);
  color: #fff4dc;
  box-shadow: inset 0 1px 0 rgb(255 255 255 / 10%), 0 8px 18px rgb(0 0 0 / 18%);
}
.cassette-label {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  padding: 9px;
  border: 1px solid #c7a875;
  border-radius: 7px;
  background: #f1dfb5;
  color: #2d211b;
}
.cassette-cover {
  width: 58px;
  height: 58px;
  flex: none;
  border-radius: 5px;
  object-fit: cover;
  box-shadow: 0 2px 5px rgb(0 0 0 / 20%);
}
.cassette-cover-fallback {
  display: grid;
  place-items: center;
  background: #d5b47e;
  color: #49352b;
  font-size: 22px;
}
.cassette-copy {
  min-width: 0;
}
.cassette-kicker {
  display: block;
  overflow: hidden;
  font-size: 8px;
  font-weight: 800;
  letter-spacing: .11em;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cassette-title {
  display: -webkit-box;
  margin-top: 3px;
  overflow: hidden;
  font-size: 13px;
  font-weight: 800;
  line-height: 1.35;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.cassette-artist {
  margin-top: 3px;
  overflow: hidden;
  color: #6b4b35;
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cassette-window {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 12px;
  padding: 9px 13px;
  border: 2px solid #806247;
  border-radius: 8px;
  background: #111;
  box-shadow: inset 0 2px 8px rgb(0 0 0 / 70%);
}
.cassette-reel {
  position: relative;
  width: 43px;
  height: 43px;
  flex: none;
  border: 3px solid #b99a6a;
  border-radius: 50%;
  background: repeating-radial-gradient(circle, #d8c39a 0 3px, #6b4b35 4px 6px, #2a211c 7px 9px);
}
.cassette-reel::after {
  position: absolute;
  inset: 14px;
  border-radius: 50%;
  background: #e6d3a7;
  box-shadow: 0 0 0 3px #3a2a22;
  content: '';
}
.cassette-tape {
  height: 7px;
  flex: 1;
  border-radius: 999px;
  background: linear-gradient(90deg, #6b4b35, #b99a6a, #6b4b35);
}
.cassette-meta {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  margin-top: auto;
  padding-top: 9px;
  color: #d6bea0;
  font-size: 10px;
}
.cassette-meta span:first-child {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cassette-meta span:last-child {
  flex: none;
}
.cassette-controls {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 0 12px 12px;
}
.cassette-control {
  display: inline-flex;
  min-height: 38px;
  align-items: center;
  justify-content: center;
  gap: 7px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--surface);
  color: var(--ink2);
  font-size: 12px;
  font-weight: 700;
  transition: border-color 160ms ease, background 160ms ease, color 160ms ease;
}
.cassette-control:hover {
  border-color: var(--brand);
  color: var(--brand);
}
.cassette-play {
  min-width: 0;
  flex: 1;
  padding: 0 14px;
  border-color: var(--brand);
  background: var(--brand);
  color: var(--accentink);
}
.cassette-play:hover {
  background: var(--saffron);
  color: #fff;
}
.cassette-icon {
  width: 38px;
  flex: none;
  padding: 0;
}
.cassette-icon.is-loved,
.cassette-icon.is-cached {
  border-color: var(--brand);
  color: var(--brand);
}

@container cassette (max-width: 359px) {
  .cassette-shell {
    padding: 8px;
  }
  .cassette-label {
    gap: 7px;
    padding: 6px;
  }
  .cassette-cover {
    width: 44px;
    height: 44px;
  }
  .cassette-window {
    gap: 7px;
    margin-top: 8px;
    padding: 6px 9px;
  }
  .cassette-reel {
    width: 32px;
    height: 32px;
    border-width: 2px;
  }
  .cassette-reel::after {
    inset: 10px;
  }
  .cassette-meta {
    padding-top: 6px;
    font-size: 9px;
  }
}

@container cassette (max-width: 319px) {
  .cassette-shell {
    padding: 6px;
  }
  .cassette-label {
    gap: 6px;
    padding: 4px;
  }
  .cassette-cover {
    width: 32px;
    height: 32px;
  }
  .cassette-kicker {
    display: none;
  }
  .cassette-title {
    font-size: 11px;
    line-height: 1.25;
    -webkit-line-clamp: 1;
  }
  .cassette-artist {
    margin-top: 2px;
    font-size: 9px;
    line-height: 1.3;
  }
  .cassette-window {
    gap: 6px;
    margin-top: 6px;
    padding: 4px 7px;
  }
  .cassette-reel {
    width: 26px;
    height: 26px;
  }
  .cassette-reel::after {
    inset: 8px;
  }
  .cassette-meta {
    padding-top: 4px;
    font-size: 8px;
  }
}
</style>
