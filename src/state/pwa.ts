import { useSyncExternalStore } from 'react';

/** Chrome / Edge / Samsung Internet event that lets us show our own "Install" button. */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'lakewood-golf:install-dismissed';

interface PwaState {
  /** Running as an installed app (opened from the Home Screen). */
  standalone: boolean;
  /** Install can be triggered with a button (Android / desktop Chrome). */
  canPrompt: boolean;
  /** iPhone / iPad: install is manual via Share → Add to Home Screen. */
  ios: boolean;
  /** A new version was installed in the background; reload to use it. */
  updateReady: boolean;
  /** User hid the install card on the Home screen. */
  dismissed: boolean;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function detectStandalone(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function detectIos(): boolean {
  const ua = navigator.userAgent;
  return /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function readDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

let state: PwaState = {
  standalone: false,
  canPrompt: false,
  ios: false,
  updateReady: false,
  dismissed: false,
};

function set(patch: Partial<PwaState>) {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}

/** Call once at startup, before React renders, so early browser events are not missed. */
export function initPwa() {
  state = { ...state, standalone: detectStandalone(), ios: detectIos(), dismissed: readDismissed() };

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    set({ canPrompt: true });
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    set({ canPrompt: false, standalone: true });
  });

  window.matchMedia?.('(display-mode: standalone)').addEventListener?.('change', () => set({ standalone: detectStandalone() }));

  // Ask the browser not to clear saved rounds when the phone is low on space.
  void navigator.storage?.persist?.().catch(() => undefined);

  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      // First install takes control silently; later changes mean a new version is active.
      if (hadController) set({ updateReady: true });
    });
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register(`${import.meta.env.BASE_URL}sw.js`)
        .then((registration) => {
          // Check for a new version whenever the app comes back to the foreground.
          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') void registration.update().catch(() => undefined);
          });
        })
        .catch(() => {
          // Offline support is optional; the app still works online.
        });
    });
  }
}

export async function promptInstall(): Promise<void> {
  if (!deferredPrompt) return;
  await deferredPrompt.prompt();
  const { outcome } = await deferredPrompt.userChoice;
  deferredPrompt = null;
  set({ canPrompt: false, standalone: outcome === 'accepted' ? true : state.standalone });
}

export function dismissInstall() {
  try {
    localStorage.setItem(DISMISS_KEY, '1');
  } catch {
    // ignore
  }
  set({ dismissed: true });
}

export function usePwa(): PwaState {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
  );
}
