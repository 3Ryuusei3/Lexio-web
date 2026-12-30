import type { WordScores } from "../types/WordScore";

/** PointsWhy's view of the whole round, instead of one word */
export const ALL = "*";

/** Letters alone have nothing to tell */
export const hasReasons = (scores?: WordScores) => !!scores && Object.values(scores).some((x) => x.r);
