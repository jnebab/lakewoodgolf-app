import { useEffect, useState } from 'react';
import { hrefFor } from '../state/router';
import { dismissSignInPrompt, signInWithGoogle, signOut, syncNow, useCloud, type CloudState } from '../sync/cloud';

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function GoogleButton({ busy }: { busy: boolean }) {
  return (
    <button type="button" className="btn btn--block btn--google" onClick={() => void signInWithGoogle()} disabled={busy}>
      <GoogleIcon />
      {busy ? 'Opening Google…' : 'Sign in with Google'}
    </button>
  );
}

/** Re-renders every 30s so "2 min ago" stays current. */
function useNow(interval = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), interval);
    return () => clearInterval(id);
  }, [interval]);
  return now;
}

function ago(at: number, now: number): string {
  const min = Math.floor((now - at) / 60_000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  return new Date(at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function statusText(c: CloudState, now: number): string {
  switch (c.status) {
    case 'syncing':
    case 'starting':
      return 'Syncing…';
    case 'synced':
      return c.lastSyncedAt ? `All rounds backed up · ${ago(c.lastSyncedAt, now)}` : 'All rounds backed up';
    case 'offline':
      return 'Offline. Rounds are saved on this phone and will sync when you are back online.';
    case 'error':
      return `Couldn't sync: ${c.error ?? 'unknown error'}. Rounds are safe on this phone; it will try again.`;
    default:
      return '';
  }
}

/** Card on the Home screen inviting the user to sign in (until they do or dismiss it). */
export function SignInCard() {
  const c = useCloud();
  if (c.status !== 'signed-out' && c.status !== 'signing-in') return null;
  if (c.promptDismissed && !c.error) return null;
  return (
    <section className="card signin-card">
      <h2>Keep your rounds safe</h2>
      <p className="muted small">
        Sign in with Google to back up every round and see them on all your devices: Safari, the Home Screen app or a
        new phone.
      </p>
      {c.error && <p className="warning">Sign-in didn't finish: {c.error}</p>}
      <GoogleButton busy={c.status === 'signing-in'} />
      <button type="button" className="install-dismiss" onClick={dismissSignInPrompt}>
        Not now
      </button>
    </section>
  );
}

/** "Account" section in Settings. */
export function AccountSection() {
  const c = useCloud();
  const now = useNow();
  if (c.status === 'off') {
    return <p className="muted small">Cloud backup isn't set up for this copy of the app yet. Rounds are saved on this device only.</p>;
  }
  if (!c.user) {
    return (
      <>
        <p className="muted small">
          Sign in with Google to back up your rounds and keep them in sync across Safari, the Home Screen app and your
          other devices. Scoring still works with no signal: rounds sync when you're back online.
        </p>
        {c.error && <p className="warning">Sign-in didn't finish: {c.error}</p>}
        {c.status === 'starting' ? <p className="muted">Checking your account…</p> : <GoogleButton busy={c.status === 'signing-in'} />}
      </>
    );
  }
  const busy = c.status === 'syncing';
  return (
    <>
      <div className="account">
        {c.user.avatarUrl ? (
          <img className="account-avatar" src={c.user.avatarUrl} alt="" width="40" height="40" referrerPolicy="no-referrer" />
        ) : (
          <span className="account-avatar account-avatar--letter" aria-hidden="true">
            {(c.user.name ?? c.user.email).slice(0, 1).toUpperCase()}
          </span>
        )}
        <div className="account-text">
          {c.user.name && <strong>{c.user.name}</strong>}
          <span className="muted small">{c.user.email}</span>
        </div>
      </div>
      <p className={`sync-status sync-status--${c.status}`} aria-live="polite">
        {statusText(c, now)}
      </p>
      <div className="button-row">
        <button type="button" className="btn" onClick={() => void syncNow()} disabled={busy}>
          {busy ? 'Syncing…' : 'Sync now'}
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => {
            if (window.confirm('Sign out on this device? Your rounds stay on this phone and in your account; they just stop syncing here.')) void signOut();
          }}
        >
          Sign out
        </button>
      </div>
    </>
  );
}

const ICON_LABEL: Partial<Record<CloudState['status'], string>> = {
  synced: 'Backed up',
  syncing: 'Syncing',
  starting: 'Syncing',
  offline: 'Offline: will sync later',
  error: 'Sync problem',
};

/** Small cloud badge in the header while signed in; opens Settings. */
export function SyncIndicator() {
  const c = useCloud();
  const label = ICON_LABEL[c.status];
  if (!c.user || !label) return null;
  return (
    <a className={`sync-indicator sync-indicator--${c.status}`} href={hrefFor({ name: 'settings' })} aria-label={`Cloud backup: ${label}`} title={label}>
      <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="currentColor"
          d="M19.35 10.04A7.49 7.49 0 0 0 12 4C9.11 4 6.6 5.64 5.35 8.04A5.994 5.994 0 0 0 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96z"
        />
        {c.status === 'synced' && <path fill="#14532d" d="M10 17.2l-3.6-3.6 1.4-1.4 2.2 2.2 5.2-5.2 1.4 1.4z" />}
        {(c.status === 'syncing' || c.status === 'starting') && <circle fill="#14532d" cx="12" cy="13.5" r="2.2" className="sync-dot" />}
        {(c.status === 'offline' || c.status === 'error') && <path fill="#14532d" d="M11 9h2v5h-2zm0 6h2v2h-2z" />}
      </svg>
    </a>
  );
}
