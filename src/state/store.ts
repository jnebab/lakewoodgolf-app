import { useSyncExternalStore } from 'react';
import { DEFAULT_RATINGS, holesForFormat } from '../data/course';
import type { AppData, FairwayResult, HoleStats, Round, RoundFormat, Settings, TeeId } from '../domain/types';

const STORAGE_KEY = 'lakewood-golf:v1';
const FAIRWAYS: readonly FairwayResult[] = ['hit', 'left', 'right'];

export function defaultData(): AppData {
  return {
    version: 1,
    rounds: [],
    settings: { ratings: structuredClone(DEFAULT_RATINGS), ratingsConfirmed: false, updatedAt: 0 },
    deletedRounds: {},
  };
}

/** Validates and normalises unknown JSON (from storage or an imported backup). */
export function parseAppData(raw: unknown): AppData {
  if (!raw || typeof raw !== 'object') throw new Error('Not a Lakewood golf backup');
  const data = raw as Partial<AppData>;
  if (data.version !== 1 || !Array.isArray(data.rounds) || !data.settings) {
    throw new Error('Unsupported backup format');
  }
  const rounds = data.rounds.map(normalizeRound);
  const deletedRounds: Record<string, number> = {};
  for (const [id, at] of Object.entries(data.deletedRounds ?? {})) {
    if (typeof at === 'number' && !rounds.some((r) => r.id === id)) deletedRounds[id] = at;
  }
  return { version: 1, rounds, settings: normalizeSettings(data.settings), deletedRounds };
}

export function normalizeSettings(settings: Partial<Settings>): Settings {
  const defaults = defaultData().settings;
  const custom = Boolean(settings.ratingsConfirmed);
  return {
    ratingsConfirmed: custom,
    // Ratings the user never saved are the built-in defaults: always use the
    // latest ones so updated official values reach existing installs.
    ratings: custom ? { ...defaults.ratings, ...settings.ratings } : defaults.ratings,
    updatedAt: typeof settings.updatedAt === 'number' ? settings.updatedAt : 0,
  };
}

/** Fills in fields added after a round was saved (older versions of the app). */
export function normalizeRound(round: Round): Round {
  const holes: Record<number, HoleStats> = {};
  for (const [n, h] of Object.entries(round.holes ?? {})) {
    const hole = { ...emptyHole(), ...h };
    if (!FAIRWAYS.includes(hole.fairway as FairwayResult)) hole.fairway = null;
    holes[Number(n)] = hole;
  }
  const updatedAt = typeof round.updatedAt === 'number' ? round.updatedAt : round.createdAt ?? 0;
  return { ...round, practice: Boolean(round.practice), holes, updatedAt };
}

/**
 * Reads the saved data. Returns null when nothing is saved. If what is saved
 * can't be read, it is copied to a separate key first so the next save never
 * destroys it.
 */
function readStored(): AppData | null {
  let json: string | null;
  try {
    json = localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
  if (!json) return null;
  try {
    return parseAppData(JSON.parse(json));
  } catch {
    try {
      localStorage.setItem(`${STORAGE_KEY}:unreadable-${Date.now()}`, json);
    } catch {
      // Nowhere to keep a copy.
    }
    return null;
  }
}

let state: AppData = readStored() ?? defaultData();
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

/** Picks up changes saved by another window or copy of the app. */
function refresh() {
  const stored = readStored();
  if (stored && JSON.stringify(stored) !== JSON.stringify(state)) {
    state = stored;
    emit();
  }
}

function setState(update: (prev: AppData) => AppData) {
  // Always build on what is saved now, not on what this window loaded earlier:
  // a copy of the app left open in the background must never overwrite rounds
  // saved since by another window.
  const base = readStored() ?? state;
  const next = update(base);
  if (next === base) {
    // Nothing changed (e.g. a sync that found nothing new): no write, no re-render.
    state = base;
    return;
  }
  state = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage full or unavailable: keep working in memory.
  }
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) refresh();
  };
  const onVisible = () => {
    if (document.visibilityState === 'visible') refresh();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener('pageshow', refresh);
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
    window.removeEventListener('pageshow', refresh);
    document.removeEventListener('visibilitychange', onVisible);
  };
}

export function useAppData(): AppData {
  return useSyncExternalStore(subscribe, () => state);
}

export function getAppData(): AppData {
  return state;
}

/** Notifies on every change in this window (used by cloud sync). */
export function watchStore(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** A change time that is always later than the previous one, even if the clock is behind. */
const stamp = (previous = 0) => Math.max(Date.now(), previous + 1);

const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export function emptyHole(): HoleStats {
  return { strokes: null, putts: 0, chips: 0, bunker: 0, penalties: 0, fairway: null };
}

const mapRound = (id: string, fn: (r: Round) => Omit<Round, 'updatedAt'>) =>
  setState((s) => ({
    ...s,
    rounds: s.rounds.map((r) => (r.id === id ? { ...fn(r), updatedAt: stamp(r.updatedAt) } : r)),
  }));

/** Removes rounds, remembering when, so the deletion also reaches your other devices. */
function withoutRounds(s: AppData, ids: ReadonlySet<string>): AppData {
  const deletedRounds = { ...s.deletedRounds };
  for (const r of s.rounds) if (ids.has(r.id)) deletedRounds[r.id] = stamp(r.updatedAt);
  return { ...s, rounds: s.rounds.filter((r) => !ids.has(r.id)), deletedRounds };
}

export const actions = {
  createRound(input: { date: string; teeId: TeeId; format: RoundFormat; practice: boolean }): string {
    const id = newId();
    const holes: Record<number, HoleStats> = {};
    for (const h of holesForFormat(input.format)) holes[h.number] = emptyHole();
    const now = Date.now();
    const round: Round = { id, ...input, holes, status: 'in-progress', createdAt: now, updatedAt: now };
    setState((s) => ({ ...s, rounds: [...s.rounds, round] }));
    return id;
  },

  updateHole(roundId: string, hole: number, patch: Partial<HoleStats>) {
    mapRound(roundId, (r) => ({ ...r, holes: { ...r.holes, [hole]: { ...r.holes[hole], ...patch } } }));
  },

  updateRound(roundId: string, patch: Partial<Pick<Round, 'date' | 'teeId' | 'practice'>>) {
    mapRound(roundId, (r) => ({ ...r, ...patch }));
  },

  completeRound(roundId: string) {
    mapRound(roundId, (r) => ({ ...r, status: 'completed' }));
  },

  reopenRound(roundId: string) {
    mapRound(roundId, (r) => ({ ...r, status: 'in-progress' }));
  },

  deleteRound(roundId: string) {
    setState((s) => withoutRounds(s, new Set([roundId])));
  },

  updateSettings(settings: Omit<Settings, 'updatedAt'>) {
    setState((s) => ({ ...s, settings: { ...settings, updatedAt: stamp(s.settings.updatedAt) } }));
  },

  /** Import a backup: it replaces everything, on this device and (when signed in) in the cloud. */
  replaceAll(data: AppData) {
    setState((s) => {
      const keep = new Set(data.rounds.map((r) => r.id));
      const cleared = withoutRounds(s, new Set(s.rounds.map((r) => r.id).filter((id) => !keep.has(id))));
      const now = Date.now();
      return {
        version: 1,
        rounds: data.rounds.map((r) => ({ ...r, updatedAt: now })),
        settings: { ...data.settings, updatedAt: stamp(s.settings.updatedAt) },
        deletedRounds: Object.fromEntries(Object.entries(cleared.deletedRounds).filter(([id]) => !keep.has(id))),
      };
    });
  },

  /** Delete every round and reset settings (on this device and, when signed in, in the cloud). */
  resetAll() {
    setState((s) => {
      const cleared = withoutRounds(s, new Set(s.rounds.map((r) => r.id)));
      return { ...defaultData(), deletedRounds: cleared.deletedRounds, settings: { ...defaultData().settings, updatedAt: stamp(s.settings.updatedAt) } };
    });
  },

  /** Apply changes merged from the cloud. Change times are kept as they are. */
  applyRemote(update: (prev: AppData) => AppData) {
    setState(update);
  },
};
