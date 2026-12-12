import type { ReactNode } from 'react';
import type { AudioEngine } from './AudioEngine';
import { AudioEngineContext } from './engineContext';

/** Подменить движок в поддереве (тесты, демо). Без провайдера useAudio() отдаёт общий движок. */
export function AudioProvider({ engine, children }: { engine: AudioEngine; children: ReactNode }) {
  return <AudioEngineContext.Provider value={engine}>{children}</AudioEngineContext.Provider>;
}
