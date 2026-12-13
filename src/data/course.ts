import type { CourseRatings, HoleInfo, RoundFormat, TeeId, TeeInfo } from '../domain/types';

export const COURSE_NAME = 'Lakewood Golf & Country Club';
export const COURSE_LOCATION = 'Cabanatuan City, Nueva Ecija';

export const TEES: readonly TeeInfo[] = [
  { id: 'gold', name: 'Gold', color: '#c9a227' },
  { id: 'blue', name: 'Blue', color: '#1f5fbf' },
  { id: 'silver', name: 'Silver', color: '#a7adb5' },
  { id: 'white', name: 'White', color: '#f4f4f0' },
  { id: 'red', name: 'Red', color: '#c8312f' },
];

const YARDS: Record<TeeId, readonly number[]> = {
  gold: [338, 419, 168, 485, 395, 170, 366, 477, 378, 408, 203, 460, 371, 455, 392, 441, 210, 551],
  blue: [315, 395, 150, 461, 368, 150, 337, 451, 356, 386, 188, 443, 334, 430, 376, 425, 189, 486],
  silver: [307, 386, 143, 453, 361, 162, 327, 441, 351, 369, 181, 421, 315, 403, 357, 415, 182, 478],
  white: [290, 356, 139, 438, 337, 135, 314, 432, 333, 338, 170, 415, 285, 370, 317, 364, 165, 463],
  red: [271, 310, 131, 390, 251, 123, 254, 365, 283, 296, 155, 375, 233, 311, 244, 305, 146, 434],
};

const PARS = [4, 4, 3, 5, 4, 3, 4, 5, 4, 4, 3, 4, 4, 5, 4, 4, 3, 5] as const;
const STROKE_INDEX = [11, 1, 15, 9, 3, 17, 13, 5, 7, 12, 16, 2, 14, 6, 10, 4, 18, 8] as const;

/** Hole data transcribed from the official Lakewood scorecard. */
export const HOLES: readonly HoleInfo[] = PARS.map((par, i) => ({
  number: i + 1,
  par,
  strokeIndex: STROKE_INDEX[i],
  yards: {
    gold: YARDS.gold[i],
    blue: YARDS.blue[i],
    silver: YARDS.silver[i],
    white: YARDS.white[i],
    red: YARDS.red[i],
  },
}));

export const FORMAT_LABELS: Record<RoundFormat, string> = {
  front9: 'Front 9',
  back9: 'Back 9',
  full18: '18 Holes',
};

export function holesForFormat(format: RoundFormat): HoleInfo[] {
  switch (format) {
    case 'front9':
      return HOLES.slice(0, 9);
    case 'back9':
      return HOLES.slice(9, 18);
    case 'full18':
      return [...HOLES];
  }
}

export function getHole(number: number): HoleInfo {
  const hole = HOLES[number - 1];
  if (!hole) throw new Error(`Unknown hole ${number}`);
  return hole;
}

export function getTee(id: TeeId): TeeInfo {
  const tee = TEES.find((t) => t.id === id);
  if (!tee) throw new Error(`Unknown tee ${id}`);
  return tee;
}

export const totalPar = (holes: readonly HoleInfo[]) => holes.reduce((sum, h) => sum + h.par, 0);

export const totalYards = (holes: readonly HoleInfo[], tee: TeeId) =>
  holes.reduce((sum, h) => sum + h.yards[tee], 0);

/**
 * Course Rating / Slope Rating per tee, from the NGAP tee list (matched by
 * yardage: NGAP's names for the two back tees are swapped relative to the
 * scorecard). Silver is not rated in NGAP, so it is interpolated by yardage
 * between Blue and White. Red is NGAP's rating for that tee (usually a women's
 * rating). 9-hole ratings are not published, so each nine gets half of the
 * 18-hole Course Rating and the same Slope.
 */
function rated(courseRating: number, slope: number) {
  const half = Math.round((courseRating / 2) * 10) / 10;
  return {
    courseRating,
    slope,
    front: { courseRating: half, slope },
    back: { courseRating: Math.round((courseRating - half) * 10) / 10, slope },
  };
}

export const DEFAULT_RATINGS: CourseRatings = {
  gold: rated(73.1, 125),
  blue: rated(71.6, 121),
  silver: rated(70.8, 120),
  white: rated(69.0, 118),
  red: rated(67.1, 115),
};

export const RATING_SOURCE: Record<TeeId, string> = {
  gold: 'NGAP',
  blue: 'NGAP',
  silver: 'Estimated from Blue & White by yardage',
  white: 'NGAP',
  red: 'NGAP',
};
