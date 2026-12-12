import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { installAudioUnlock } from './audio';
import { installTouchGuards } from './platform/touchGuards';
import '@fontsource-variable/nunito';
import './ui/tokens.css';
import './styles/global.css';

installTouchGuards();
installAudioUnlock();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
