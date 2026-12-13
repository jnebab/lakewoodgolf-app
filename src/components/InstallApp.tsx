import { dismissInstall, promptInstall, usePwa } from '../state/pwa';

/** iOS share icon (square with an arrow), drawn inline so it matches Safari's button. */
function ShareIcon() {
  return (
    <svg className="share-icon" viewBox="0 0 24 24" aria-hidden width="18" height="18">
      <path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8 11H6a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function Instructions({ ios }: { ios: boolean }) {
  if (ios) {
    return (
      <ol className="install-steps">
        <li>
          Open this page in <strong>Safari</strong>.
        </li>
        <li>
          Tap the <strong>Share</strong> button <ShareIcon /> in the toolbar.
        </li>
        <li>
          Scroll down and tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>.
        </li>
      </ol>
    );
  }
  return (
    <ol className="install-steps">
      <li>
        Open the browser menu (<strong>⋮</strong> in Chrome).
      </li>
      <li>
        Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.
      </li>
    </ol>
  );
}

/**
 * Card that helps the user install the app to their Home Screen.
 * `variant="home"` can be dismissed; `variant="settings"` always shows the status.
 */
export function InstallApp({ variant }: { variant: 'home' | 'settings' }) {
  const pwa = usePwa();

  if (pwa.standalone) {
    return variant === 'settings' ? (
      <p className="success">✓ Installed. You're using the Home Screen app, and it works offline.</p>
    ) : null;
  }
  if (variant === 'home' && pwa.dismissed) return null;

  return (
    <section className="card install-card" aria-label="Install the app">
      <div className="install-head">
        <img src="./icon-192.png" alt="" width="44" height="44" />
        <div>
          <strong>Add Lakewood Golf to your Home Screen</strong>
          <small>Opens full screen like an app, and works offline on the course.</small>
        </div>
      </div>
      {pwa.canPrompt ? (
        <button type="button" className="btn btn--primary btn--block" onClick={() => void promptInstall()}>
          Install app
        </button>
      ) : (
        <Instructions ios={pwa.ios} />
      )}
      {variant === 'home' && (
        <button type="button" className="install-dismiss" onClick={dismissInstall}>
          Not now
        </button>
      )}
    </section>
  );
}

export function UpdateBanner() {
  const { updateReady } = usePwa();
  if (!updateReady) return null;
  return (
    <div className="update-banner" role="status">
      <span>A new version is ready.</span>
      <button type="button" onClick={() => window.location.reload()}>
        Reload
      </button>
    </div>
  );
}
