import { useContext } from 'react';
import type { AudioEngine } from './AudioEngine';
import { getAudioEngine } from './engine';
import { AudioEngineContext } from './engineContext';

export function useAudio(): AudioEngine {
  return useContext(AudioEngineContext) ?? getAudioEngine();
}
