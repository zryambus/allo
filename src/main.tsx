import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { installTouchGuards } from './platform/touchGuards';
import '@fontsource-variable/nunito';
import './ui/tokens.css';
import './styles/global.css';

installTouchGuards();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
