import { useSyncExternalStore } from 'react';
import { DEFAULT_RATINGS, holesForFormat } from '../data/course';
import type { AppData, FairwayResult, HoleStats, Round, RoundFormat, Settings, TeeId } from '../domain/types';

const STORAGE_KEY = 'lakewood-golf:v1';
const FAIRWAYS: readonly FairwayResult[] = ['hit', 'left', 'right'];

export function defaultData(): AppData {
  return {
    version: 1,
    rounds: [],
    settings: { ratings: structuredClone(DEFAULT_RATINGS), ratingsConfirmed: false },
  };
}

/** Validates and normalises unknown JSON (from storage or an imported backup). */
export function parseAppData(raw: unknown): AppData {
  if (!raw || typeof raw !== 'object') throw new Error('Not a Lakewood golf backup');
  const data = raw as Partial<AppData>;
  if (data.version !== 1 || !Array.isArray(data.rounds) || !data.settings) {
    throw new Error('Unsupported backup format');
  }
  const defaults = defaultData();
  const rounds = data.rounds.map(normalizeRound);
  const custom = Boolean(data.settings.ratingsConfirmed);
  return {
    version: 1,
    rounds,
    settings: {
      ratingsConfirmed: custom,
      // Ratings the user never saved are the built-in defaults: always use the
      // latest ones so updated official values reach existing installs.
      ratings: custom ? { ...defaults.settings.ratings, ...data.settings.ratings } : defaults.settings.ratings,
    },
  };
}

/** Fills in fields added after a round was saved (older versions of the app). */
function normalizeRound(round: Round): Round {
  const holes: Record<number, HoleStats> = {};
  for (const [n, h] of Object.entries(round.holes ?? {})) {
    const hole = { ...emptyHole(), ...h };
    if (!FAIRWAYS.includes(hole.fairway as FairwayResult)) hole.fairway = null;
    holes[Number(n)] = hole;
  }
  return { ...round, practice: Boolean(round.practice), holes };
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
  state = update(readStored() ?? state);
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

const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export function emptyHole(): HoleStats {
  return { strokes: null, putts: 0, chips: 0, bunker: 0, penalties: 0, fairway: null };
}

const mapRound = (id: string, fn: (r: Round) => Round) =>
  setState((s) => ({ ...s, rounds: s.rounds.map((r) => (r.id === id ? fn(r) : r)) }));

export const actions = {
  createRound(input: { date: string; teeId: TeeId; format: RoundFormat; practice: boolean }): string {
    const id = newId();
    const holes: Record<number, HoleStats> = {};
    for (const h of holesForFormat(input.format)) holes[h.number] = emptyHole();
    const round: Round = { id, ...input, holes, status: 'in-progress', createdAt: Date.now() };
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
    setState((s) => ({ ...s, rounds: s.rounds.filter((r) => r.id !== roundId) }));
  },

  updateSettings(settings: Settings) {
    setState((s) => ({ ...s, settings }));
  },

  replaceAll(data: AppData) {
    setState(() => data);
  },

  resetAll() {
    setState(() => defaultData());
  },
};
