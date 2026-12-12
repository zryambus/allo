import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/nunito';
import '../ui/tokens.css';
import './gallery.css';
import { Gallery } from './Gallery';
import { getAudioEngine, installAudioUnlock } from '../audio';

installAudioUnlock();
// Для e2e-проверок движка.
(window as Window & { __alloAudio?: unknown }).__alloAudio = getAudioEngine();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Gallery />
  </StrictMode>,
);
