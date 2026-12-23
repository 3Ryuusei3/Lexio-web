/**
 * The daily challenge being played, kept on the device as it goes. Only the
 * first game of a challenge ranks, so leaving halfway (closing the page,
 * reloading) can't be a way to see the board and start again: that game
 * counts with what it had. It goes to the queue of scores to send
 * (services/pendingScores) the next time the app opens.
 */
import { queuePendingScore } from "../../services/pendingScores";
import type { DailyScoreParams } from "../../services/dailyChallenge";

const KEY = "lexio-daily-live";
/** The clock's end and a moment for the round to be saved by itself */
const GRACE_MS = 15_000;

interface LiveDaily {
  args: DailyScoreParams;
  endsAt: number;
}

/** This page is playing it: it will save it itself */
let playing = false;

export function noteLiveDaily(args: DailyScoreParams, endsAt: number) {
  playing = true;
  try {
    localStorage.setItem(KEY, JSON.stringify({ args, endsAt } satisfies LiveDaily));
  } catch {
    /* no storage: nothing to keep */
  }
}

/** This player left one of this challenge halfway and it is still to be
 *  sent: it is the one that counts */
export function hasLeftDaily(name: string, challengeNumber: number, language: string): boolean {
  if (playing) return false;
  try {
    const live = JSON.parse(localStorage.getItem(KEY) ?? "null") as LiveDaily | null;
    return (
      live?.args?.name === name &&
      live.args.challenge_number === challengeNumber &&
      live.args.language === language
    );
  } catch {
    return false;
  }
}

/** The game ended and its score is on its way */
export function clearLiveDaily() {
  playing = false;
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing kept */
  }
}

/**
 * A game left halfway: to the queue. Only once its clock is over (another
 * tab may be playing it), unless a new one starts now (`force`).
 */
export function settleLeftDaily(force = false, now = Date.now()): boolean {
  if (playing && !force) return false;
  let live: LiveDaily | null;
  try {
    live = JSON.parse(localStorage.getItem(KEY) ?? "null");
  } catch {
    live = null;
  }
  if (!live?.args || (!force && now < live.endsAt + GRACE_MS)) return false;
  clearLiveDaily();
  queuePendingScore({ kind: "daily", args: live.args as unknown as Record<string, unknown> });
  return true;
}
