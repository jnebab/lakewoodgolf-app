import { describe, expect, it } from 'vitest';
import { parseAppData } from './store';

describe('parseAppData', () => {
  it('upgrades rounds saved by an older version (no penalties / practice fields)', () => {
    const data = parseAppData({
      version: 1,
      rounds: [
        {
          id: 'a',
          date: '2026-12-01',
          teeId: 'white',
          format: 'front9',
          status: 'completed',
          createdAt: 1,
          holes: { 1: { strokes: 5, putts: 2, chips: 1, bunker: 0 } },
        },
      ],
      settings: { ratingsConfirmed: false, ratings: {} },
    });
    expect(data.rounds[0].practice).toBe(false);
    expect(data.rounds[0].holes[1]).toEqual({ strokes: 5, putts: 2, chips: 1, bunker: 0, penalties: 0, fairway: null });
  });

  it('rejects files that are not backups', () => {
    expect(() => parseAppData({ hello: 'world' })).toThrow();
  });
});
