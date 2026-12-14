import { getHole, holesForFormat } from '../data/course';
import type { HoleStats, Round } from './types';

export interface RoundStats {
  holesPlayed: number;
  holesInRound: number;
  strokes: number;
  par: number;
  /** Strokes relative to par for the holes played. */
  toPar: number;
  putts: number;
  chips: number;
  bunker: number;
  penalties: number;
  /** Fairways hit off the tee (par 4 and 5 holes with a recorded tee shot). */
  fairwaysHit: number;
  fairwaysMissedLeft: number;
  fairwaysMissedRight: number;
  fairwayChances: number;
  /** Green in regulation: strokes − putts ≤ par − 2. */
  greensInRegulation: number;
  onePutts: number;
  threePutts: number;
  /** Missed the green in regulation but made par or better. */
  scrambles: number;
  scrambleChances: number;
  /** Played a greenside bunker shot and still made par or better. */
  sandSaves: number;
  sandSaveChances: number;
}

export function isHoleScored(stats: HoleStats | undefined): stats is HoleStats & { strokes: number } {
  return stats?.strokes != null;
}

export function holeGir(par: number, stats: HoleStats & { strokes: number }): boolean {
  return stats.strokes - stats.putts <= par - 2;
}

export function roundStats(round: Round): RoundStats {
  const holes = holesForFormat(round.format);
  const s: RoundStats = {
    holesPlayed: 0,
    holesInRound: holes.length,
    strokes: 0,
    par: 0,
    toPar: 0,
    putts: 0,
    chips: 0,
    bunker: 0,
    penalties: 0,
    fairwaysHit: 0,
    fairwaysMissedLeft: 0,
    fairwaysMissedRight: 0,
    fairwayChances: 0,
    greensInRegulation: 0,
    onePutts: 0,
    threePutts: 0,
    scrambles: 0,
    scrambleChances: 0,
    sandSaves: 0,
    sandSaveChances: 0,
  };
  for (const hole of holes) {
    const h = round.holes[hole.number];
    if (!isHoleScored(h)) continue;
    s.holesPlayed += 1;
    s.strokes += h.strokes;
    s.par += hole.par;
    s.putts += h.putts;
    s.chips += h.chips;
    s.bunker += h.bunker;
    s.penalties += h.penalties;
    if (hole.par >= 4 && h.fairway) {
      s.fairwayChances += 1;
      if (h.fairway === 'hit') s.fairwaysHit += 1;
      else if (h.fairway === 'left') s.fairwaysMissedLeft += 1;
      else s.fairwaysMissedRight += 1;
    }
    if (h.putts === 1) s.onePutts += 1;
    if (h.putts >= 3) s.threePutts += 1;
    const gir = holeGir(hole.par, h);
    if (gir) {
      s.greensInRegulation += 1;
    } else {
      s.scrambleChances += 1;
      if (h.strokes <= hole.par) s.scrambles += 1;
    }
    if (h.bunker > 0) {
      s.sandSaveChances += 1;
      if (h.strokes <= hole.par) s.sandSaves += 1;
    }
  }
  s.toPar = s.strokes - s.par;
  return s;
}

/** Problems with a hole entry worth flagging to the user. */
export function holeWarnings(holeNumber: number, stats: HoleStats): string[] {
  const warnings: string[] = [];
  if (stats.strokes == null) return warnings;
  const used = stats.putts + stats.chips + stats.bunker + stats.penalties;
  if (used >= stats.strokes) {
    warnings.push(
      'Putts + chips + bunker shots + penalties should be fewer than total strokes (total strokes include penalties).',
    );
  }
  if (stats.strokes > getHole(holeNumber).par + 10) warnings.push('That is a very high score. Double-check it.');
  return warnings;
}

export interface AggregateStats {
  rounds: number;
  holes: number;
  /** Average strokes over par per 18 holes. */
  avgToParPer18: number | null;
  avgPuttsPer18: number | null;
  puttsPerHole: number | null;
  chipsPer18: number | null;
  bunkerPer18: number | null;
  penaltiesPer18: number | null;
  fairwayPct: number | null;
  missLeftPct: number | null;
  missRightPct: number | null;
  girPct: number | null;
  scramblePct: number | null;
  sandSavePct: number | null;
  threePuttsPer18: number | null;
  onePuttPct: number | null;
}

const pct = (n: number, d: number) => (d === 0 ? null : (n / d) * 100);
const per18 = (n: number, holes: number) => (holes === 0 ? null : (n / holes) * 18);

export function aggregateStats(rounds: readonly Round[]): AggregateStats {
  const all = rounds.filter((r) => r.status === 'completed').map(roundStats);
  const sum = (key: keyof RoundStats) => all.reduce((acc, s) => acc + s[key], 0);
  const holes = sum('holesPlayed');
  return {
    rounds: all.length,
    holes,
    avgToParPer18: per18(sum('toPar'), holes),
    avgPuttsPer18: per18(sum('putts'), holes),
    puttsPerHole: holes === 0 ? null : sum('putts') / holes,
    chipsPer18: per18(sum('chips'), holes),
    bunkerPer18: per18(sum('bunker'), holes),
    penaltiesPer18: per18(sum('penalties'), holes),
    fairwayPct: pct(sum('fairwaysHit'), sum('fairwayChances')),
    missLeftPct: pct(sum('fairwaysMissedLeft'), sum('fairwayChances')),
    missRightPct: pct(sum('fairwaysMissedRight'), sum('fairwayChances')),
    girPct: pct(sum('greensInRegulation'), holes),
    scramblePct: pct(sum('scrambles'), sum('scrambleChances')),
    sandSavePct: pct(sum('sandSaves'), sum('sandSaveChances')),
    threePuttsPer18: per18(sum('threePutts'), holes),
    onePuttPct: pct(sum('onePutts'), holes),
  };
}

export function formatToPar(toPar: number): string {
  if (toPar === 0) return 'E';
  return toPar > 0 ? `+${toPar}` : `${toPar}`;
}
