import { describe, expect, it } from 'vitest';
import { aggregateStats, formatToPar, holeWarnings, roundStats } from './stats';
import type { Round } from './types';

function round(holes: Round['holes'], status: Round['status'] = 'completed'): Round {
  return { id: 'x', date: '2026-01-01', teeId: 'blue', format: 'front9', holes, status, practice: false, createdAt: 1, updatedAt: 1 };
}

describe('roundStats', () => {
  it('derives GIR, scrambling and sand saves from strokes and putts', () => {
    const r = round({
      1: { strokes: 4, putts: 2, chips: 0, bunker: 0, penalties: 0, fairway: null }, // par 4, GIR, par
      2: { strokes: 5, putts: 1, chips: 1, bunker: 0, penalties: 0, fairway: null }, // par 4, missed GIR, bogey
      3: { strokes: 3, putts: 1, chips: 0, bunker: 1, penalties: 0, fairway: null }, // par 3, missed GIR, sand save
      4: { strokes: 7, putts: 3, chips: 0, bunker: 0, penalties: 0, fairway: null }, // par 5, GIR (4 to green? 7−3=4 > 3) → no
      5: { strokes: null, putts: 0, chips: 0, bunker: 0, penalties: 0, fairway: null },
    });
    const s = roundStats(r);
    expect(s.holesPlayed).toBe(4);
    expect(s.strokes).toBe(19);
    expect(s.par).toBe(16);
    expect(s.toPar).toBe(3);
    expect(s.putts).toBe(7);
    expect(s.chips).toBe(1);
    expect(s.bunker).toBe(1);
    expect(s.greensInRegulation).toBe(1);
    expect(s.scrambleChances).toBe(3);
    expect(s.scrambles).toBe(1);
    expect(s.sandSaveChances).toBe(1);
    expect(s.sandSaves).toBe(1);
    expect(s.onePutts).toBe(2);
    expect(s.threePutts).toBe(1);
  });
});

describe('aggregateStats', () => {
  it('normalises to 18 holes and skips rounds in progress', () => {
    const nine = round(Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => [n, { strokes: 5, putts: 2, chips: 1, bunker: 0, penalties: 0, fairway: null }])));
    const a = aggregateStats([nine, { ...nine, status: 'in-progress' }]);
    expect(a.rounds).toBe(1);
    expect(a.avgPuttsPer18).toBe(36);
    expect(a.chipsPer18).toBe(18);
  });
});

describe('penalties', () => {
  it('totals penalty strokes per round and per 18', () => {
    const r = round({
      1: { strokes: 6, putts: 2, chips: 0, bunker: 0, penalties: 1, fairway: null },
      2: { strokes: 7, putts: 2, chips: 0, bunker: 0, penalties: 2, fairway: null },
    });
    expect(roundStats(r).penalties).toBe(3);
    expect(aggregateStats([r]).penaltiesPer18).toBe(27);
  });
});

describe('holeWarnings', () => {
  it('flags impossible combinations', () => {
    expect(holeWarnings(1, { strokes: 3, putts: 2, chips: 1, bunker: 0, penalties: 0, fairway: null })).toHaveLength(1);
    expect(holeWarnings(1, { strokes: 4, putts: 2, chips: 1, bunker: 0, penalties: 0, fairway: null })).toHaveLength(0);
    expect(holeWarnings(1, { strokes: 4, putts: 2, chips: 0, bunker: 0, penalties: 2, fairway: null })).toHaveLength(1);
  });
});

describe('formatToPar', () => {
  it('formats relative scores', () => {
    expect(formatToPar(0)).toBe('E');
    expect(formatToPar(5)).toBe('+5');
    expect(formatToPar(-2)).toBe('-2');
  });
});

describe('fairways', () => {
  it('counts fairways on par 4 and 5 only, with misses left and right', () => {
    const base = { putts: 2, chips: 0, bunker: 0, penalties: 0 };
    const r = round({
      1: { ...base, strokes: 4, fairway: 'hit' }, // par 4
      2: { ...base, strokes: 5, fairway: 'left' }, // par 4
      3: { ...base, strokes: 3, fairway: 'hit' }, // par 3: ignored
      4: { ...base, strokes: 5, fairway: 'right' }, // par 5
      5: { ...base, strokes: 4, fairway: null }, // par 4, not recorded
      6: { ...base, strokes: null, fairway: 'hit' }, // not scored
    });
    const s = roundStats(r);
    expect([s.fairwaysHit, s.fairwaysMissedLeft, s.fairwaysMissedRight, s.fairwayChances]).toEqual([1, 1, 1, 3]);
    const a = aggregateStats([r]);
    expect(a.fairwayPct).toBeCloseTo(33.33, 1);
    expect(a.missLeftPct).toBeCloseTo(33.33, 1);
  });

  it('reports no fairway percentage when none were recorded', () => {
    const r = round({ 1: { strokes: 4, putts: 2, chips: 0, bunker: 0, penalties: 0, fairway: null } });
    expect(aggregateStats([r]).fairwayPct).toBeNull();
  });
});
