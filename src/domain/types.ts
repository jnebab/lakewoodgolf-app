export type TeeId = 'gold' | 'blue' | 'silver' | 'white' | 'red';

export type RoundFormat = 'front9' | 'back9' | 'full18';

export type RoundStatus = 'in-progress' | 'completed';

export interface HoleInfo {
  number: number;
  par: number;
  /** "Handicap" row on the scorecard: 1 = hardest hole, 18 = easiest. */
  strokeIndex: number;
  yards: Record<TeeId, number>;
}

export interface TeeInfo {
  id: TeeId;
  name: string;
  /** Swatch colour shown in the UI. */
  color: string;
}

/** Tee shot on a par 4 or par 5. */
export type FairwayResult = 'hit' | 'left' | 'right';

export interface HoleStats {
  /** Total strokes on the hole (including penalties). `null` = not entered yet. */
  strokes: number | null;
  putts: number;
  /** Pitch / chip shots around the green. */
  chips: number;
  /** Greenside bunker shots. */
  bunker: number;
  /** Penalty strokes (already included in `strokes`). */
  penalties: number;
  /** Fairway off the tee (par 4 and 5 only). `null` = not recorded. */
  fairway: FairwayResult | null;
}

export interface Round {
  id: string;
  /** ISO date, yyyy-mm-dd. */
  date: string;
  teeId: TeeId;
  format: RoundFormat;
  /** Keyed by hole number (1–18). Only the holes in the format are present. */
  holes: Record<number, HoleStats>;
  status: RoundStatus;
  /** Practice rounds are tracked for stats but never count toward the handicap. */
  practice: boolean;
  createdAt: number;
  /** Last change (ms). Used to merge rounds between devices: the newest change wins. */
  updatedAt: number;
}

export interface Rating {
  courseRating: number;
  slope: number;
}

export interface TeeRating extends Rating {
  front: Rating;
  back: Rating;
}

export type CourseRatings = Record<TeeId, TeeRating>;

export interface Settings {
  ratings: CourseRatings;
  /** True once the user has saved their own ratings in Settings; otherwise the built-in defaults are used. */
  ratingsConfirmed: boolean;
  /** Last change (ms), for syncing between devices. 0 = never changed. */
  updatedAt: number;
}

export interface AppData {
  version: 1;
  rounds: Round[];
  settings: Settings;
  /** Deleted round id → when it was deleted (ms), so deletions reach your other devices. */
  deletedRounds: Record<string, number>;
}
