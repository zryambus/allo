import { createContext } from 'react';
import type { AudioEngine } from './AudioEngine';

export const AudioEngineContext = createContext<AudioEngine | null>(null);
