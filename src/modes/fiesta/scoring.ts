/**
 * FIESTA points, BABEL style: each game gives a base and the party adds on
 * top. Speed (answering early), a streak of right answers in a row, rounds
 * worth more than others (the final round of a game, the party's last
 * game) and a little push for whoever is far behind.
 */
import type { ScoreParts } from "./types";

/** Speed bonus: up to half the base, for answering at once */
export const SPEED_SHARE = 0.5;
/** Each right answer in a row adds ×0.1 (from the second), up to ×1.5 */
export const STREAK_STEP = 0.1;
export const STREAK_MAX = 1.5;
/** The final round of a game with several */
export const FINAL_ROUND = 1.5;
/** The party's last game */
export const LAST_GAME = 2;
/** Under this share of the leader's points: +25 % (Remontada) */
export const COMEBACK_BELOW = 0.5;
export const COMEBACK_BONUS = 0.25;

export const streakMultiplier = (streak: number) =>
  streak < 2 ? 1 : Math.min(STREAK_MAX, 1 + STREAK_STEP * (streak - 1));

export function roundMultiplier(finalRound: boolean, lastGame: boolean) {
  return (finalRound ? FINAL_ROUND : 1) * (lastGame ? LAST_GAME : 1);
}

/** Behind the leader by more than half (and the leader has points) */
export const isComeback = (mine: number, leader: number) => leader > 0 && mine < leader * COMEBACK_BELOW;

/**
 * A right answer's points: (base + speed) × streak × round, then the
 * comeback share on top. Wrong answers or no base: nothing.
 */
export function scoreParts(opts: {
  base: number;
  /** 0–1, how early */
  speed: number;
  /** Right answers in a row, this one included */
  streak: number;
  round: number;
  comeback: boolean;
}): ScoreParts {
  if (opts.base <= 0) return { base: 0, speed: 0, streak: 1, round: 1, comeback: 0, total: 0 };
  const speed = Math.round(opts.base * SPEED_SHARE * Math.max(0, Math.min(1, opts.speed)));
  const streak = streakMultiplier(opts.streak);
  const sub = Math.round((opts.base + speed) * streak * opts.round);
  const comeback = opts.comeback ? Math.round(sub * COMEBACK_BONUS) : 0;
  return { base: opts.base, speed, streak, round: opts.round, comeback, total: sub + comeback };
}

/** A team game made it: every player gets this; half way, half of it */
export const TEAM_BONUS = 300;

/** How a team game went: its rounds (4 of 5 to make it, half for half), or
 *  for one-round games the verdict and how far it got */
export function teamLevel(rounds: number, roundsOk: number, teamOk: boolean, progress?: number): "full" | "half" | "none" {
  if (rounds > 1) {
    const share = roundsOk / rounds;
    return share >= 0.8 ? "full" : share >= 0.5 ? "half" : "none";
  }
  if (teamOk) return "full";
  return (progress ?? 0) >= 0.5 ? "half" : "none";
}

export const teamBonus = (level: "full" | "half" | "none", lastGame: boolean) =>
  (level === "full" ? TEAM_BONUS : level === "half" ? TEAM_BONUS / 2 : 0) * (lastGame ? LAST_GAME : 1);
