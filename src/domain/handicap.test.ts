import { describe, expect, it } from 'vitest';
import { DEFAULT_RATINGS, HOLES, holesForFormat } from '../data/course';
import {
  adjustedGrossScore,
  applyCaps,
  calculationRule,
  computeHandicap,
  courseHandicap,
  expectedNineHoleDifferential,
  roundToTenth,
  strokesReceived,
} from './handicap';
import type { CourseRatings, Round, RoundFormat, TeeRating } from './types';

// Simple ratings so differential = AGS − 72 for 18 holes and AGS − 36 for a nine.
const flat: TeeRating = {
  courseRating: 72,
  slope: 113,
  front: { courseRating: 36, slope: 113 },
  back: { courseRating: 36, slope: 113 },
};
const RATINGS: CourseRatings = { gold: flat, blue: flat, silver: flat, white: flat, red: flat };

let seq = 0;
function makeRound(
  overPar: number | ((hole: number, par: number) => number),
  { format = 'full18' as RoundFormat, date = '2026-01-01' } = {},
): Round {
  const holes: Round['holes'] = {};
  const list = holesForFormat(format);
  list.forEach((h, i) => {
    let strokes: number;
    if (typeof overPar === 'function') strokes = overPar(h.number, h.par);
    else {
      // Spread `overPar` strokes over the holes as evenly as possible.
      const extra = Math.floor(overPar / list.length) + (i < overPar % list.length ? 1 : 0);
      strokes = h.par + extra;
    }
    holes[h.number] = { strokes, putts: 2, chips: 0, bunker: 0, penalties: 0, fairway: null };
  });
  seq += 1;
  return { id: `r${seq}`, date, teeId: 'white', format, holes, status: 'completed', practice: false, createdAt: seq, updatedAt: seq };
}

const day = (n: number) => new Date(Date.UTC(2026, 0, 1 + n)).toISOString().slice(0, 10);

describe('helpers', () => {
  it('rounds to the nearest tenth with .5 up', () => {
    expect(roundToTenth(14.25)).toBe(14.3);
    expect(roundToTenth(14.24)).toBe(14.2);
    expect(roundToTenth(8.48)).toBe(8.5);
  });

  it('follows the WHS table for short scoring records', () => {
    expect(calculationRule(2)).toBeNull();
    expect(calculationRule(3)).toEqual({ count: 1, adjustment: -2 });
    expect(calculationRule(6)).toEqual({ count: 2, adjustment: -1 });
    expect(calculationRule(10)).toEqual({ count: 3, adjustment: 0 });
    expect(calculationRule(19)).toEqual({ count: 7, adjustment: 0 });
    expect(calculationRule(20)).toEqual({ count: 8, adjustment: 0 });
  });

  it('calculates course handicap', () => {
    expect(courseHandicap(14, { courseRating: 71.3, slope: 128 }, 72)).toBe(15);
    expect(courseHandicap(14, { courseRating: 35.6, slope: 128 }, 36, true)).toBe(8);
  });

  it('matches the USGA 9-hole worked example (index 14.0 → expected ≈ 8.5)', () => {
    expect(roundToTenth(expectedNineHoleDifferential(14))).toBe(8.5);
    expect(roundToTenth(7.2 + expectedNineHoleDifferential(14))).toBe(15.7);
  });
});

describe('strokesReceived', () => {
  it('gives strokes to the hardest holes first', () => {
    const s = strokesReceived(20, HOLES);
    expect(s.get(2)).toBe(2); // SI 1
    expect(s.get(12)).toBe(2); // SI 2
    expect(s.get(5)).toBe(1); // SI 3
    expect(s.get(17)).toBe(1); // SI 18
    expect([...s.values()].reduce((a, b) => a + b, 0)).toBe(20);
  });

  it('ranks stroke index within the nine for 9-hole rounds', () => {
    const s = strokesReceived(3, holesForFormat('front9'));
    expect([...s.entries()].filter(([, v]) => v === 1).map(([k]) => k).sort((a, b) => a - b)).toEqual([2, 5, 8]);
  });

  it('gives strokes back on the easiest holes for plus handicaps', () => {
    const s = strokesReceived(-2, HOLES);
    expect(s.get(17)).toBe(-1); // SI 18
    expect(s.get(6)).toBe(-1); // SI 17
    expect(s.get(2)).toBe(0);
  });
});

describe('adjustedGrossScore', () => {
  it('caps at par + 5 before an index exists', () => {
    const round = makeRound((n, par) => (n === 1 ? 12 : par));
    expect(adjustedGrossScore(round, null)).toBe(72 + 5);
  });

  it('caps at net double bogey once an index exists', () => {
    // Hole 2 is SI 1: with course handicap 1 the cap is par 4 + 2 + 1 = 7.
    const round = makeRound((n, par) => (n === 2 ? 10 : par));
    expect(adjustedGrossScore(round, 1)).toBe(72 + 3);
    expect(adjustedGrossScore(round, 0)).toBe(72 + 2);
  });
});

describe('computeHandicap', () => {
  it('needs three scores before producing an index', () => {
    const rounds = [makeRound(18, { date: day(0) }), makeRound(18, { date: day(1) })];
    const h = computeHandicap(rounds, RATINGS);
    expect(h.index).toBeNull();
    expect(h.scoresNeeded).toBe(1);
  });

  it('uses lowest differential − 2.0 with three scores', () => {
    const rounds = [makeRound(20, { date: day(0) }), makeRound(18, { date: day(1) }), makeRound(22, { date: day(2) })];
    const h = computeHandicap(rounds, RATINGS);
    expect(h.records.map((r) => r.differential)).toEqual([20, 18, 22]);
    expect(h.index).toBe(16);
  });

  it('averages the best 8 of the last 20', () => {
    // Differentials 10..29 in ascending order, so no ESR or cap is triggered.
    const rounds = Array.from({ length: 20 }, (_, i) => makeRound(10 + i, { date: day(i) }));
    const h = computeHandicap(rounds, RATINGS);
    expect(h.records).toHaveLength(20);
    // best 8: 10..17 → mean 13.5
    expect(h.index).toBe(13.5);
    expect(h.countingRecordIds.size).toBe(8);
  });

  it('ignores scores older than the most recent 20', () => {
    const rounds = [
      makeRound(0, { date: day(0) }),
      ...Array.from({ length: 20 }, (_, i) => makeRound(20, { date: day(i + 1) })),
    ];
    const h = computeHandicap(rounds, RATINGS);
    expect(h.records).toHaveLength(21);
    // With the 0.0 score included the index was 17.5; once it drops out it is 20.0
    // (an increase of 2.5 over the Low Index, so no cap applies).
    expect(h.history.at(-2)?.index).toBe(17.5);
    expect(h.index).toBe(20);
    expect(h.lowIndex).toBe(17.5);
  });

  it('applies an Exceptional Score Reduction', () => {
    const base = [makeRound(20, { date: day(0) }), makeRound(20, { date: day(1) }), makeRound(20, { date: day(2) })];
    // Index is now 18.0. A differential of 8.0 is 10 better → −2 on the last 20.
    const great = makeRound(8, { date: day(3) });
    const h = computeHandicap([...base, great], RATINGS);
    expect(h.byRound[great.id].indexBefore).toBe(18);
    expect(h.byRound[great.id].exceptionalReduction).toBe(2);
    expect(h.records.every((r) => r.esrAdjustment === -2)).toBe(true);
    // 4 scores: lowest 1 − 1.0 → (8 − 2) − 1 = 5.0
    expect(h.index).toBe(5);
  });

  it('pairs two 9-hole scores when there is no index yet', () => {
    const a = makeRound(5, { format: 'front9', date: day(0) });
    const b = makeRound(7, { format: 'back9', date: day(1) });
    const h1 = computeHandicap([a], RATINGS);
    expect(h1.byRound[a.id].pending).toBe(true);
    expect(h1.records).toHaveLength(0);

    const h2 = computeHandicap([a, b], RATINGS);
    expect(h2.records).toHaveLength(1);
    expect(h2.records[0]).toMatchObject({ source: 'combined 9s', differential: 12, roundIds: [a.id, b.id] });
    expect(h2.byRound[a.id].pending).toBe(false);
  });

  it('adds the expected score to a 9-hole round once an index exists', () => {
    const base = [makeRound(20, { date: day(0) }), makeRound(20, { date: day(1) }), makeRound(20, { date: day(2) })];
    const nine = makeRound(9, { format: 'front9', date: day(3) });
    const h = computeHandicap([...base, nine], RATINGS);
    // index 18.0 → expected 0.52·18 + 1.2 = 10.56; 9 + 10.56 = 19.56 → 19.6
    expect(h.byRound[nine.id].differential).toBe(19.6);
    expect(h.records.at(-1)?.source).toBe('9-hole + expected');
  });

  it('never counts practice rounds', () => {
    const rounds = [0, 1, 2].map((i) => makeRound(18, { date: day(i) }));
    const practice = { ...makeRound(0, { date: day(3) }), practice: true };
    const h = computeHandicap([...rounds, practice], RATINGS);
    expect(h.records).toHaveLength(3);
    expect(h.byRound[practice.id]).toBeUndefined();
    expect(h.index).toBe(16);
  });

  it('ignores rounds that are still in progress', () => {
    const r = { ...makeRound(10), status: 'in-progress' as const };
    expect(computeHandicap([r], RATINGS).records).toHaveLength(0);
  });

  it('works with the default Lakewood ratings', () => {
    const rounds = [0, 1, 2].map((i) => makeRound(18, { date: day(i) }));
    const h = computeHandicap(rounds, DEFAULT_RATINGS);
    // White 18: CR 69.0 / 118 → (113/118)·(90 − 69.0) = 20.1 → index 18.1
    expect(h.records[0].differential).toBe(20.1);
    expect(h.index).toBe(18.1);
  });
});

describe('applyCaps', () => {
  it('does nothing within 3.0 of the low index', () => {
    expect(applyCaps(13, 10)).toEqual({ index: 13, cap: null });
  });
  it('halves the increase above 3.0 (soft cap)', () => {
    expect(applyCaps(15, 10)).toEqual({ index: 14, cap: 'soft' });
  });
  it('limits the increase to 5.0 (hard cap)', () => {
    expect(applyCaps(20, 10)).toEqual({ index: 15, cap: 'hard' });
  });
});
