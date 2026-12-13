/**
 * World Handicap System (WHS) calculations, the system NGAP uses in the
 * Philippines. Implements the 2024 Rules of Handicapping as closely as a
 * personal tracker can:
 *
 *  - Adjusted Gross Score via Net Double Bogey (par + 5 cap before an index exists)
 *  - Score Differential = (113 / Slope) × (AGS − Course Rating), PCC assumed 0
 *  - 9-hole scores: combined with an expected 9-hole differential once an
 *    index exists, otherwise paired with the next 9-hole score
 *  - Best-N-of-last-20 table with the low-record adjustments
 *  - Exceptional Score Reduction, soft cap and hard cap
 */
import { holesForFormat, totalPar } from '../data/course';
import type { CourseRatings, HoleInfo, Rating, Round } from './types';

export const MAX_HANDICAP_INDEX = 54;
export const SCORES_IN_RECORD = 20;
export const MIN_SCORES_FOR_INDEX = 3;

/** WHS rounds to the nearest tenth, with .5 rounded upward. */
export function roundToTenth(value: number): number {
  return Math.round(value * 10 + 1e-9) / 10;
}

interface CalcRule {
  count: number;
  adjustment: number;
}

/** WHS Rule 5.2a: how many differentials to average when the record is short. */
export function calculationRule(scoreCount: number): CalcRule | null {
  if (scoreCount < MIN_SCORES_FOR_INDEX) return null;
  if (scoreCount === 3) return { count: 1, adjustment: -2 };
  if (scoreCount === 4) return { count: 1, adjustment: -1 };
  if (scoreCount === 5) return { count: 1, adjustment: 0 };
  if (scoreCount === 6) return { count: 2, adjustment: -1 };
  if (scoreCount <= 8) return { count: 2, adjustment: 0 };
  if (scoreCount <= 11) return { count: 3, adjustment: 0 };
  if (scoreCount <= 14) return { count: 4, adjustment: 0 };
  if (scoreCount <= 16) return { count: 5, adjustment: 0 };
  if (scoreCount <= 18) return { count: 6, adjustment: 0 };
  if (scoreCount === 19) return { count: 7, adjustment: 0 };
  return { count: 8, adjustment: 0 };
}

/** Course Handicap for 18 holes, or for 9 holes when `nineHoles` is true. */
export function courseHandicap(index: number, rating: Rating, par: number, nineHoles = false): number {
  const hi = nineHoles ? index / 2 : index;
  return Math.round(hi * (rating.slope / 113) + (rating.courseRating - par));
}

/**
 * Handicap strokes received on each hole for a given course handicap.
 * Strokes go to the hardest holes first (lowest stroke index among the holes
 * played). A plus handicap gives strokes back on the easiest holes first.
 */
export function strokesReceived(courseHcp: number, holes: readonly HoleInfo[]): Map<number, number> {
  const ranked = [...holes].sort((a, b) => a.strokeIndex - b.strokeIndex);
  const n = ranked.length;
  const result = new Map<number, number>();
  const amount = Math.abs(courseHcp);
  const base = Math.floor(amount / n);
  const extra = amount % n;
  ranked.forEach((hole, i) => {
    const rank = i + 1;
    if (courseHcp >= 0) {
      result.set(hole.number, base + (rank <= extra ? 1 : 0));
    } else {
      result.set(hole.number, 0 - (base + (rank > n - extra ? 1 : 0)));
    }
  });
  return result;
}

/** Maximum score per hole used for handicap purposes. */
export function maxHoleScore(hole: HoleInfo, strokes: number | null): number {
  // `strokes` here are handicap strokes; null means no index yet.
  return strokes === null ? hole.par + 5 : hole.par + 2 + strokes;
}

export function adjustedGrossScore(round: Round, courseHcp: number | null): number {
  const holes = holesForFormat(round.format);
  const received = courseHcp === null ? null : strokesReceived(courseHcp, holes);
  return holes.reduce((sum, hole) => {
    const gross = round.holes[hole.number]?.strokes;
    if (gross == null) throw new Error(`Hole ${hole.number} has no score`);
    const cap = maxHoleScore(hole, received ? received.get(hole.number)! : null);
    return sum + Math.min(gross, cap);
  }, 0);
}

export function scoreDifferential(adjustedGross: number, rating: Rating): number {
  return (113 / rating.slope) * (adjustedGross - rating.courseRating);
}

/**
 * Expected 9-hole Score Differential for a given Handicap Index.
 * The official WHS table is not published; this linear fit reproduces the
 * USGA's worked example (index 14.0 → ≈ 8.5).
 */
export function expectedNineHoleDifferential(index: number): number {
  return 0.52 * index + 1.2;
}

export function ratingFor(ratings: CourseRatings, round: Pick<Round, 'teeId' | 'format'>): Rating {
  const tee = ratings[round.teeId];
  if (round.format === 'front9') return tee.front;
  if (round.format === 'back9') return tee.back;
  return { courseRating: tee.courseRating, slope: tee.slope };
}

export type ScoreSource = '18-hole' | '9-hole + expected' | 'combined 9s';

/** One entry in the scoring record (what NGAP would list as a posted score). */
export interface ScoreRecord {
  id: string;
  roundIds: string[];
  date: string;
  source: ScoreSource;
  /** Rounded 18-hole Score Differential as originally calculated. */
  differential: number;
  /** Sum of Exceptional Score Reductions applied to this score (≤ 0). */
  esrAdjustment: number;
}

export interface RoundHandicapInfo {
  roundId: string;
  indexBefore: number | null;
  courseHandicap: number | null;
  adjustedGrossScore: number;
  /** Unrounded 9-hole differential for 9-hole rounds. */
  nineHoleDifferential?: number;
  /** Final 18-hole differential, or null while waiting for a second 9. */
  differential: number | null;
  recordId: string | null;
  /** True for a 9-hole score waiting to be combined with another 9. */
  pending: boolean;
  exceptionalReduction: number;
  indexAfter: number | null;
}

export interface IndexHistoryEntry {
  date: string;
  roundId: string;
  index: number | null;
  scoreCount: number;
}

export interface HandicapSummary {
  index: number | null;
  lowIndex: number | null;
  records: ScoreRecord[];
  /** Record ids among the latest 20 that count toward the current index. */
  countingRecordIds: Set<string>;
  byRound: Record<string, RoundHandicapInfo>;
  history: IndexHistoryEntry[];
  /** Scores still needed before an index exists (0 once established). */
  scoresNeeded: number;
  cap: 'soft' | 'hard' | null;
}

const effective = (r: ScoreRecord) => r.differential + r.esrAdjustment;

/** Index from the latest differentials, before caps. Returns null if < 3 scores. */
export function indexFromRecords(records: readonly ScoreRecord[]): { index: number; counting: ScoreRecord[] } | null {
  const recent = records.slice(-SCORES_IN_RECORD);
  const rule = calculationRule(recent.length);
  if (!rule) return null;
  const counting = [...recent].sort((a, b) => effective(a) - effective(b)).slice(0, rule.count);
  const avg = counting.reduce((s, r) => s + effective(r), 0) / rule.count;
  return { index: Math.min(roundToTenth(avg + rule.adjustment), MAX_HANDICAP_INDEX), counting };
}

/** WHS Rule 5.8: soft cap (50% above +3.0) and hard cap (+5.0) over the Low Index. */
export function applyCaps(index: number, lowIndex: number | null): { index: number; cap: 'soft' | 'hard' | null } {
  if (lowIndex === null) return { index, cap: null };
  const diff = index - lowIndex;
  if (diff <= 3) return { index, cap: null };
  const soft = lowIndex + 3 + (diff - 3) / 2;
  if (soft > lowIndex + 5) return { index: roundToTenth(lowIndex + 5), cap: 'hard' };
  return { index: roundToTenth(soft), cap: 'soft' };
}

function daysBetween(fromIso: string, toIso: string): number {
  return (Date.parse(toIso) - Date.parse(fromIso)) / 86_400_000;
}

export function sortRoundsChronologically(rounds: readonly Round[]): Round[] {
  return [...rounds].sort((a, b) => (a.date === b.date ? a.createdAt - b.createdAt : a.date < b.date ? -1 : 1));
}

/** Replays every completed round in date order and builds the handicap record. */
export function computeHandicap(rounds: readonly Round[], ratings: CourseRatings): HandicapSummary {
  const completed = sortRoundsChronologically(rounds.filter((r) => r.status === 'completed' && !r.practice));
  const records: ScoreRecord[] = [];
  const byRound: Record<string, RoundHandicapInfo> = {};
  const history: IndexHistoryEntry[] = [];
  let index: number | null = null;
  let cap: HandicapSummary['cap'] = null;
  let pendingNine: RoundHandicapInfo | null = null;

  for (const round of completed) {
    const holes = holesForFormat(round.format);
    const par = totalPar(holes);
    const rating = ratingFor(ratings, round);
    const isNine = round.format !== 'full18';
    const courseHcp = index === null ? null : courseHandicap(index, rating, par, isNine);
    const ags = adjustedGrossScore(round, courseHcp);
    const rawDiff = scoreDifferential(ags, rating);

    const info: RoundHandicapInfo = {
      roundId: round.id,
      indexBefore: index,
      courseHandicap: courseHcp,
      adjustedGrossScore: ags,
      nineHoleDifferential: isNine ? rawDiff : undefined,
      differential: null,
      recordId: null,
      pending: false,
      exceptionalReduction: 0,
      indexAfter: index,
    };
    byRound[round.id] = info;

    let differential: number;
    let source: ScoreSource;
    let roundIds = [round.id];
    if (!isNine) {
      differential = roundToTenth(rawDiff);
      source = '18-hole';
    } else if (index !== null) {
      differential = roundToTenth(rawDiff + expectedNineHoleDifferential(index));
      source = '9-hole + expected';
    } else if (pendingNine) {
      differential = roundToTenth(pendingNine.nineHoleDifferential! + rawDiff);
      source = 'combined 9s';
      roundIds = [pendingNine.roundId, round.id];
    } else {
      info.pending = true;
      pendingNine = info;
      continue;
    }

    const record: ScoreRecord = {
      id: roundIds.join('+'),
      roundIds,
      date: round.date,
      source,
      differential,
      esrAdjustment: 0,
    };
    records.push(record);
    for (const id of roundIds) {
      byRound[id].differential = differential;
      byRound[id].recordId = record.id;
      byRound[id].pending = false;
    }
    if (source === 'combined 9s') pendingNine = null;

    // Exceptional Score Reduction (Rule 5.9)
    if (index !== null) {
      const gap = index - differential;
      const reduction = gap >= 10 ? 2 : gap >= 7 ? 1 : 0;
      if (reduction > 0) {
        for (const r of records.slice(-SCORES_IN_RECORD)) r.esrAdjustment -= reduction;
        info.exceptionalReduction = reduction;
      }
    }

    const calc = indexFromRecords(records);
    if (calc) {
      // Low Handicap Index: lowest index in the 365 days before this score,
      // only once the record holds 20 scores.
      const window = history.filter(
        (h) => h.index !== null && h.scoreCount >= SCORES_IN_RECORD && daysBetween(h.date, round.date) <= 365,
      );
      const lowIndex = records.length >= SCORES_IN_RECORD && window.length ? Math.min(...window.map((h) => h.index!)) : null;
      const capped = applyCaps(calc.index, lowIndex);
      index = capped.index;
      cap = capped.cap;
    }

    for (const id of roundIds) byRound[id].indexAfter = index;
    history.push({ date: round.date, roundId: round.id, index, scoreCount: records.length });
  }

  const current = indexFromRecords(records);
  const lowWindow = history.filter((h) => h.index !== null && h.scoreCount >= SCORES_IN_RECORD);
  const lastDate = history.at(-1)?.date;
  const lowCandidates = lastDate ? lowWindow.filter((h) => daysBetween(h.date, lastDate) <= 365) : [];

  return {
    index,
    lowIndex: lowCandidates.length ? Math.min(...lowCandidates.map((h) => h.index!)) : null,
    records,
    countingRecordIds: new Set(current?.counting.map((r) => r.id) ?? []),
    byRound,
    history,
    scoresNeeded: Math.max(0, MIN_SCORES_FOR_INDEX - records.length),
    cap,
  };
}

/** Course Handicap to show before teeing off. */
export function playingCourseHandicap(
  index: number | null,
  ratings: CourseRatings,
  round: Pick<Round, 'teeId' | 'format'>,
): number | null {
  if (index === null) return null;
  const holes = holesForFormat(round.format);
  return courseHandicap(index, ratingFor(ratings, round), totalPar(holes), round.format !== 'full18');
}
