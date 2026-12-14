import { beforeEach, describe, expect, it, vi } from 'vitest';

const KEY = 'lakewood-golf:v1';

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  };
}

const newRound = { date: '2026-12-14', teeId: 'white', format: 'front9', practice: false } as const;

describe('store saving', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal('localStorage', memoryStorage());
  });

  it('never overwrites rounds saved by another open copy of the app', async () => {
    const appA = await import('./store');
    appA.actions.createRound(newRound); // yesterday, in window A
    vi.resetModules();
    const appB = await import('./store'); // window B opened later
    appB.actions.createRound(newRound);
    // Window A was left open in the background and saves again.
    appA.actions.createRound(newRound);
    const saved = JSON.parse(localStorage.getItem(KEY)!);
    expect(saved.rounds).toHaveLength(3);
  });

  it('keeps a copy of unreadable data instead of overwriting it', async () => {
    localStorage.setItem(KEY, '{"version":1,"rounds":"broken"');
    const { actions } = await import('./store');
    actions.createRound(newRound);
    const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)!);
    const copy = keys.find((k) => k.startsWith(`${KEY}:unreadable-`));
    expect(copy && localStorage.getItem(copy)).toBe('{"version":1,"rounds":"broken"');
  });

  it('adds an empty fairway to rounds saved before fairways existed', async () => {
    const { parseAppData } = await import('./store');
    const data = parseAppData({
      version: 1,
      rounds: [{ id: 'a', date: '2026-12-13', teeId: 'white', format: 'front9', status: 'completed', createdAt: 1, holes: { 1: { strokes: 5, putts: 2, chips: 0, bunker: 0, penalties: 0, fairway: 'bogus' } } }],
      settings: { ratingsConfirmed: false, ratings: {} },
    });
    expect(data.rounds[0].holes[1].fairway).toBeNull();
  });
});
