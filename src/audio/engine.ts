import { AudioEngine } from './AudioEngine';

let engine: AudioEngine | null = null;

/** Единственный движок на всё приложение (один AudioContext). */
export function getAudioEngine(): AudioEngine {
  engine ??= new AudioEngine({
    createContext: () => new AudioContext({ latencyHint: 'interactive' }),
    clipUrl: (id) => `${import.meta.env.BASE_URL}audio/${id}.mp3`,
    fetchClip: async (url) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.arrayBuffer();
    },
    warn: (message) => console.warn(message),
  });
  return engine;
}

interface AudioSession {
  type: 'auto' | 'playback' | 'transient' | 'transient-solo' | 'ambient' | 'play-and-record';
}

/**
 * Разблокирует звук при любом касании, а не только на экране включения: iOS приостанавливает
 * AudioContext при сворачивании, звонке или блокировке экрана, и вернуть звук можно только жестом.
 */
export function installAudioUnlock(target: Document = document): () => void {
  // Safari 17+: тип сессии playback — звук игры слышен и при включённом беззвучном режиме
  // (по умолчанию Web Audio на iPhone молчит, если переключатель на корпусе в «беззвучно»).
  const session = (navigator as Navigator & { audioSession?: AudioSession }).audioSession;
  if (session) session.type = 'playback';

  const resume = () => {
    const audio = getAudioEngine();
    if (audio.state !== 'running') void audio.unlock();
  };
  const opts: AddEventListenerOptions = { capture: true, passive: true };
  target.addEventListener('pointerdown', resume, opts);
  target.addEventListener('keydown', resume, opts);
  return () => {
    target.removeEventListener('pointerdown', resume, opts);
    target.removeEventListener('keydown', resume, opts);
  };
}
