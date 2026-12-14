import { describe, expect, it } from 'vitest';
import type { AppData, Round } from '../domain/types';
import { defaultData } from '../state/store';
import { freshMeta, mergeCloud, syncOnce, type CloudRound, type CloudSettings, type LocalStore, type Remote, type SyncMeta } from './engine';

/** An in-memory stand-in for the Supabase tables, with a server-side change order. */
function fakeCloud() {
  let seq = 0;
  const rows = new Map<string, CloudRound & { seq: number }>();
  let settings: (CloudSettings & { seq: number }) | null = null;
  const remote: Remote = {
    async pull(cursor) {
      const since = cursor ? Number(cursor) : 0;
      const changed = [...rows.values()].filter((r) => r.seq > since).sort((a, b) => a.seq - b.seq);
      return {
        rounds: changed.map(({ seq: _seq, ...r }) => structuredClone(r)),
        settings: settings && { data: structuredClone(settings.data), version: settings.version },
        cursor: changed.length ? String(changed.at(-1)!.seq) : cursor,
      };
    },
    async push(rounds, s) {
      for (const r of rounds) rows.set(r.id, { ...structuredClone(r), seq: ++seq });
      if (s) settings = { ...structuredClone(s), seq: ++seq };
    },
  };
  return { remote, rows };
}

/** A phone: its own local data plus what it knows about the cloud. */
function device(data: AppData = defaultData()) {
  let state = data;
  let meta: SyncMeta = freshMeta('user-1');
  const store: LocalStore = { get: () => state, apply: (fn) => (state = fn(state)) };
  return {
    get data() {
      return state;
    },
    set: (fn: (d: AppData) => AppData) => (state = fn(state)),
    sync: async (remote: Remote) => (meta = await syncOnce(remote, store, meta)),
  };
}

let clock = 1_000;
function round(id: string, extra: Partial<Round> = {}): Round {
  clock += 10;
  return {
    id,
    date: '2026-12-13',
    teeId: 'white',
    format: 'front9',
    holes: { 1: { strokes: 5, putts: 2, chips: 0, bunker: 0, penalties: 0, fairway: null } },
    status: 'completed',
    practice: false,
    createdAt: clock,
    updatedAt: clock,
    ...extra,
  };
}
const add = (r: Round) => (d: AppData) => ({ ...d, rounds: [...d.rounds, r] });
const ids = (d: AppData) => d.rounds.map((r) => r.id).sort();

describe('cloud sync', () => {
  it('combines rounds from two phones (e.g. Safari and the Home Screen app)', async () => {
    const { remote } = fakeCloud();
    const safari = device();
    const homeScreen = device();
    safari.set(add(round('yesterday')));
    homeScreen.set(add(round('today')));
    await safari.sync(remote);
    await homeScreen.sync(remote);
    await safari.sync(remote);
    expect(ids(safari.data)).toEqual(['today', 'yesterday']);
    expect(ids(homeScreen.data)).toEqual(['today', 'yesterday']);
  });

  it('restores everything on a new or reinstalled app', async () => {
    const { remote } = fakeCloud();
    const old = device();
    old.set(add(round('a')));
    old.set(add(round('b')));
    await old.sync(remote);
    const reinstalled = device();
    await reinstalled.sync(remote);
    expect(ids(reinstalled.data)).toEqual(['a', 'b']);
    expect(reinstalled.data.rounds.find((r) => r.id === 'a')).toEqual(old.data.rounds.find((r) => r.id === 'a'));
  });

  it('keeps the newest change when a round was edited on both phones', async () => {
    const { remote } = fakeCloud();
    const a = device();
    const b = device();
    a.set(add(round('r')));
    await a.sync(remote);
    await b.sync(remote);
    a.set((d) => ({ ...d, rounds: d.rounds.map((r) => ({ ...r, practice: true, updatedAt: 5_000 })) }));
    b.set((d) => ({ ...d, rounds: d.rounds.map((r) => ({ ...r, date: '2026-12-01', updatedAt: 6_000 })) }));
    await a.sync(remote);
    await b.sync(remote);
    await a.sync(remote);
    for (const d of [a, b]) {
      expect(d.data.rounds[0].date).toBe('2026-12-01');
      expect(d.data.rounds[0].practice).toBe(false);
    }
  });

  it('sends deletions to the other phones', async () => {
    const { remote, rows } = fakeCloud();
    const a = device();
    const b = device();
    a.set(add(round('keep')));
    a.set(add(round('drop')));
    await a.sync(remote);
    await b.sync(remote);
    b.set((d) => ({ ...d, rounds: d.rounds.filter((r) => r.id !== 'drop'), deletedRounds: { drop: 9_000 } }));
    await b.sync(remote);
    await a.sync(remote);
    expect(ids(a.data)).toEqual(['keep']);
    expect(rows.get('drop')?.deleted).toBe(true);
  });

  it('does not bring back a round deleted on this phone while offline', async () => {
    const { remote } = fakeCloud();
    const a = device();
    a.set(add(round('r')));
    await a.sync(remote);
    a.set((d) => ({ ...d, rounds: [], deletedRounds: { r: 9_500 } }));
    await a.sync(remote);
    await a.sync(remote);
    expect(ids(a.data)).toEqual([]);
  });

  it('uploads only what changed', async () => {
    const { remote } = fakeCloud();
    const pushes: number[] = [];
    const counting: Remote = { pull: remote.pull, push: async (r, s) => (pushes.push(r.length), remote.push(r, s)) };
    const a = device();
    a.set(add(round('a')));
    a.set(add(round('b')));
    await a.sync(counting);
    await a.sync(counting);
    a.set((d) => ({ ...d, rounds: d.rounds.map((r) => (r.id === 'b' ? { ...r, practice: true, updatedAt: r.updatedAt + 1 } : r)) }));
    await a.sync(counting);
    expect(pushes).toEqual([2, 1]);
  });

  it('syncs saved course ratings', async () => {
    const { remote } = fakeCloud();
    const a = device();
    const b = device();
    a.set((d) => ({ ...d, settings: { ...d.settings, ratingsConfirmed: true, updatedAt: 7_000, ratings: { ...d.settings.ratings, white: { ...d.settings.ratings.white, slope: 119 } } } }));
    await a.sync(remote);
    await b.sync(remote);
    expect(b.data.settings.ratingsConfirmed).toBe(true);
    expect(b.data.settings.ratings.white.slope).toBe(119);
  });

  it('ignores cloud rows older than the local copy', () => {
    const local = add(round('r', { updatedAt: 8_000, practice: true }))(defaultData());
    const merged = mergeCloud(local, [{ id: 'r', data: round('r', { updatedAt: 7_000 }), deleted: false, version: 7_000 }], null);
    expect(merged.rounds[0].practice).toBe(true);
  });
});
