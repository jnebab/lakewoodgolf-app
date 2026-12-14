import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';
import { initPwa } from './state/pwa';
import { initCloud } from './sync/cloud';

// Register the service worker and install listeners before the first render.
initPwa();
// Restores the Google sign-in (or finishes it after the redirect back) and starts syncing.
void initCloud();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
