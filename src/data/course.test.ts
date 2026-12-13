import { describe, expect, it } from 'vitest';
import { HOLES, holesForFormat, TEES, totalPar, totalYards } from './course';

// OUT / IN / GRS totals as printed on the Lakewood scorecard.
const PRINTED = {
  gold: [3196, 3491, 6687],
  blue: [2983, 3257, 6240],
  silver: [2931, 3121, 6052],
  white: [2774, 2887, 5661],
  red: [2378, 2499, 4877],
} as const;

describe('Lakewood scorecard data', () => {
  it('has 18 holes, par 36/36/72', () => {
    expect(HOLES).toHaveLength(18);
    expect(totalPar(holesForFormat('front9'))).toBe(36);
    expect(totalPar(holesForFormat('back9'))).toBe(36);
    expect(totalPar(HOLES)).toBe(72);
  });

  it.each(TEES.map((t) => t.id))('%s tee yardages add up to the printed totals', (tee) => {
    const [out, inn, total] = PRINTED[tee];
    expect(totalYards(holesForFormat('front9'), tee)).toBe(out);
    expect(totalYards(holesForFormat('back9'), tee)).toBe(inn);
    expect(totalYards(HOLES, tee)).toBe(total);
  });

  it('uses each stroke index 1–18 exactly once (odd on the front, even on the back)', () => {
    expect(HOLES.map((h) => h.strokeIndex).sort((a, b) => a - b)).toEqual(Array.from({ length: 18 }, (_, i) => i + 1));
    expect(holesForFormat('front9').every((h) => h.strokeIndex % 2 === 1)).toBe(true);
    expect(holesForFormat('back9').every((h) => h.strokeIndex % 2 === 0)).toBe(true);
  });
});
