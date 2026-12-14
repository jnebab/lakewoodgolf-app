/**
 * Google sign-in and background sync with Supabase.
 *
 * Rounds are always saved on the device first. Once signed in, the app syncs
 * when it opens, shortly after every change, when it comes back to the
 * foreground and when the connection returns.
 */
import { useSyncExternalStore } from 'react';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { actions, getAppData, watchStore } from '../state/store';
import { freshMeta, syncOnce, type SyncMeta } from './engine';

const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL ?? '';
const SUPABASE_KEY: string = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '';
export const cloudConfigured = Boolean(SUPABASE_URL && SUPABASE_KEY);

const META_KEY = 'lakewood-golf:sync:v1';
const RETURN_KEY = 'lakewood-golf:after-sign-in';
const PROMPT_DISMISSED_KEY = 'lakewood-golf:sign-in-dismissed';
const CHANGE_DELAY_MS = 1500;
const RETRY_MS = 60_000;

export type CloudStatus = 'off' | 'starting' | 'signed-out' | 'signing-in' | 'syncing' | 'synced' | 'offline' | 'error';

export interface CloudUser {
  email: string;
  name: string | null;
  avatarUrl: string | null;
}

export interface CloudState {
  status: CloudStatus;
  user: CloudUser | null;
  lastSyncedAt: number | null;
  error: string | null;
  promptDismissed: boolean;
}

let cloud: CloudState = {
  status: cloudConfigured ? 'starting' : 'off',
  user: null,
  lastSyncedAt: null,
  error: null,
  promptDismissed: readFlag(PROMPT_DISMISSED_KEY),
};
const listeners = new Set<() => void>();

function set(patch: Partial<CloudState>) {
  cloud = { ...cloud, ...patch };
  for (const l of listeners) l();
}

export function useCloud(): CloudState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => cloud,
  );
}

function readFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function readMeta(userId: string): SyncMeta {
  try {
    const meta = JSON.parse(localStorage.getItem(META_KEY) ?? 'null') as SyncMeta | null;
    if (meta && meta.userId === userId && meta.synced) return meta;
  } catch {
    // Start over: a full sync is always safe.
  }
  return freshMeta(userId);
}

function writeMeta(meta: SyncMeta | null) {
  try {
    if (meta) localStorage.setItem(META_KEY, JSON.stringify(meta));
    else localStorage.removeItem(META_KEY);
  } catch {
    // The next sync just does more work.
  }
}

let client: SupabaseClient | null = null;
let session: Session | null = null;
let running = false;
let again = false;
let timer: ReturnType<typeof setTimeout> | undefined;
/** True while cloud changes are written locally: those aren't new local changes to upload. */
let applyingRemote = false;

function toUser(s: Session): CloudUser {
  const m = s.user.user_metadata ?? {};
  return {
    email: s.user.email ?? '',
    name: (m.full_name as string | undefined) ?? (m.name as string | undefined) ?? null,
    avatarUrl: (m.avatar_url as string | undefined) ?? (m.picture as string | undefined) ?? null,
  };
}

/** Sync soon (coalesces bursts of changes, e.g. tapping + three times). */
export function scheduleSync(delay = 0) {
  if (!session) return;
  clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), delay);
}

export async function syncNow(): Promise<void> {
  if (!client || !session) return;
  if (running) {
    again = true;
    return;
  }
  running = true;
  set({ status: 'syncing', error: null });
  try {
    const { supabaseRemote } = await import('./supabaseRemote');
    const userId = session.user.id;
    const meta = await syncOnce(
      supabaseRemote(client, userId),
      {
        get: getAppData,
        apply: (update) => {
          applyingRemote = true;
          try {
            actions.applyRemote(update);
          } finally {
            applyingRemote = false;
          }
        },
      },
      readMeta(userId),
    );
    writeMeta(meta);
    set({ status: 'synced', lastSyncedAt: Date.now() });
  } catch (e) {
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    set(
      offline
        ? { status: 'offline', error: null }
        : { status: 'error', error: e instanceof Error ? e.message : String(e) },
    );
    scheduleSync(RETRY_MS);
  } finally {
    running = false;
    if (again) {
      again = false;
      scheduleSync(0);
    }
  }
}

function onSession(next: Session | null) {
  const wasSignedIn = Boolean(session);
  session = next;
  if (next) {
    set({ status: cloud.status === 'synced' ? 'synced' : 'syncing', user: toUser(next), error: null });
    if (!wasSignedIn) {
      // Back from Google: return to the screen the sign-in started from.
      const back = sessionStorage.getItem(RETURN_KEY);
      if (back !== null) {
        sessionStorage.removeItem(RETURN_KEY);
        if (back && back !== window.location.hash) window.location.hash = back;
      }
      scheduleSync(0);
    }
  } else {
    clearTimeout(timer);
    set({ status: 'signed-out', user: null });
  }
}

/** Reads `?error=…` that Google or Supabase sends back when sign-in fails or is cancelled. */
function takeCallbackError(): string | null {
  const url = new URL(window.location.href);
  const message = url.searchParams.get('error_description') ?? url.searchParams.get('error');
  if (!message) return null;
  for (const k of ['error', 'error_code', 'error_description']) url.searchParams.delete(k);
  window.history.replaceState(window.history.state, '', url.toString());
  return message.replace(/\+/g, ' ');
}

export async function initCloud(): Promise<void> {
  if (!cloudConfigured || client) return;
  const callbackError = takeCallbackError();
  try {
    const { createClient } = await import('@supabase/supabase-js');
    client = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
  } catch (e) {
    set({ status: 'error', error: e instanceof Error ? e.message : String(e) });
    return;
  }

  // Supabase recommends not calling other Supabase methods inside this callback.
  client.auth.onAuthStateChange((_event, next) => setTimeout(() => onSession(next), 0));
  const { data, error } = await client.auth.getSession();
  onSession(data.session);
  if (!data.session && (callbackError || error)) {
    sessionStorage.removeItem(RETURN_KEY);
    set({ status: 'signed-out', error: callbackError ?? error?.message ?? null });
  }

  watchStore(() => {
    if (!applyingRemote) scheduleSync(CHANGE_DELAY_MS);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') scheduleSync(0);
  });
  window.addEventListener('online', () => scheduleSync(0));
}

export async function signInWithGoogle(): Promise<void> {
  if (!client) return;
  set({ status: 'signing-in', error: null });
  sessionStorage.setItem(RETURN_KEY, window.location.hash);
  const { error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: {
      // The app's own address (no #route): Supabase sends the user back here with ?code=…
      redirectTo: `${window.location.origin}${window.location.pathname}`,
      queryParams: { prompt: 'select_account' },
    },
  });
  if (error) set({ status: 'signed-out', error: error.message });
}

/** Signs out on this device. Rounds stay on the phone; they just stop syncing. */
export async function signOut(): Promise<void> {
  if (!client) return;
  clearTimeout(timer);
  await client.auth.signOut({ scope: 'local' });
  writeMeta(null);
  set({ status: 'signed-out', user: null, lastSyncedAt: null, error: null });
}

export function dismissSignInPrompt() {
  try {
    localStorage.setItem(PROMPT_DISMISSED_KEY, '1');
  } catch {
    // Only hides the card for this visit.
  }
  set({ promptDismissed: true });
}
