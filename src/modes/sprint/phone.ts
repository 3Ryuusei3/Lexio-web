/**
 * COOPERATIVO, a phone's copy of the room's lane. The host's is the good
 * one, but it arrives late and in jumps, so the phone goes ahead of it by
 * the same rules: its own words count at once and the next level starts on
 * time. Each word stays pending (and is sent again) until the host's lane
 * has it or has gone past its level.
 */
import { submitWord, tickLane, type Lane, type LaneCtx } from "./engine";

export interface PendingWord {
  level: number;
  word: string;
  /** When it was written, and last sent (local ms) */
  at: number;
  sentAt: number;
}

/** Not counted after this long (the room's connection down for good): stop
 *  showing it */
export const PENDING_MS = 45_000;

/** The breather ends by itself; hints and the end are the host's to say */
export const phoneTick = (lane: Lane, ctxOf: (lane: Lane) => LaneCtx, now: number): Lane =>
  lane.phase === "breather" ? tickLane(lane, ctxOf(lane), now) : lane;

/** A word of this phone's, ahead of the host. Not the hint it gives: with
 *  somebody else's word at the same time it would be another letter, and
 *  the one shown would change */
export function phoneWord(...args: Parameters<typeof submitWord>): ReturnType<typeof submitWord> {
  const { lane, result } = submitWord(...args);
  const { hints } = args[0];
  return { result, lane: lane.hints === hints ? lane : { ...lane, hints } };
}

/** The host's lane with this phone's words that aren't in it yet */
export function settle(
  hostLane: Lane,
  pending: readonly PendingWord[],
  ctxOf: (lane: Lane) => LaneCtx,
  me: number | undefined,
  now: number,
): { lane: Lane; pending: PendingWord[] } {
  let lane = phoneTick(hostLane, ctxOf, now);
  const left: PendingWord[] = [];
  // (what the host still has to count; not what it has, nor what came too
  // late for its level)
  const { level, phase, found } = lane;
  for (const p of pending) {
    if (phase === "over" || now - p.at > PENDING_MS || p.level < level) continue;
    if (p.level === level && (phase !== "play" || found.some((f) => f.word === p.word))) continue;
    left.push(p);
    if (p.level !== lane.level) continue;
    lane = phoneWord(lane, ctxOf(lane), p.word, Math.max(p.at, lane.since), me).lane;
    lane = phoneTick(lane, ctxOf, now);
  }
  return { lane, pending: left };
}
