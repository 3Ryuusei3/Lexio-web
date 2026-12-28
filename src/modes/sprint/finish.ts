/**
 * SPRINT's last run (components/sprint/SprintFinish): the game played again
 * in a few seconds, along the page's own track. How far is said by the
 * points, so that running past the record's flag is beating it. Distances in
 * "views": 1 = as far as the eye is from the tile, where things look half as big.
 */
import { resultTotal, type LevelResult } from "./engine";

/** A level, on average */
const LEVEL_VIEWS = 1;
/** Two things on the track are never closer than this */
const APART = 0.24;
/** The last arch is always this far behind when it stops: over the tile it
 *  hid what is ahead (the next one, the flag) */
const CLEAR = 0.3;
/** What is ahead when it stops: always in sight */
const AHEAD = 0.5;

export interface Finish {
  /** How far it runs */
  end: number;
  /** The arch where each level starts, from the 2nd to the one reached */
  gates: { level: number; at: number }[];
  /** The next one, not reached */
  next: { level: number; at: number };
  /** The record there was: `beaten`, it's left behind */
  flag: { at: number; beaten: boolean } | null;
}

export function finishOf(
  { level, results }: { level: number; results: LevelResult[] },
  score: number,
  best: { score: number; level: number } | null,
): Finish {
  const views = (Math.max(1, level) * LEVEL_VIEWS) / Math.max(1, score);
  let sum = 0;
  const gates: Finish["gates"] = [];
  for (const r of results) {
    sum += resultTotal(r);
    // (given up right after a level: the next one never started)
    if (r.level < level) gates.push({ level: r.level + 1, at: sum * views });
  }
  const end = Math.max(score * views, (gates[gates.length - 1]?.at ?? 0) + CLEAR);
  if (!best?.score) return { end, gates, next: { level: level + 1, at: end + AHEAD }, flag: null };

  if (score > best.score) {
    let at = best.score * views;
    // (off an arch it falls on, without changing sides)
    const near = gates.find((g) => Math.abs(g.at - at) < APART);
    if (near) at = near.at + (at < near.at ? -APART : APART);
    at = Math.min(at, end - APART);
    return { end, gates, next: { level: level + 1, at: end + AHEAD }, flag: { at, beaten: true } };
  }
  // Short of it: as far as it was, but in sight. The next level's arch before
  // it if the record was in that level or later (just behind: any further,
  // the arch hid it)
  const further = best.level > level;
  const most = AHEAD + APART;
  const flag = end + (further ? most : Math.min(most, Math.max(APART, (best.score - score) * views)));
  return {
    end,
    gates,
    next: { level: level + 1, at: further ? end + AHEAD : Math.max(end + AHEAD, flag + APART) },
    flag: { at: flag, beaten: false },
  };
}

/** The more levels, the longer, but never long */
export const finishMs = (level: number) => Math.min(2800, 1400 + 130 * level);

/** Part of the way run at `u` (0–1) of its time: it sets off, runs and slows down */
export const runEase = (u: number) => {
  const x = Math.min(1, Math.max(0, u)) ** 0.85;
  return x * x * (3 - 2 * x);
};

/** …and back: at what part of its time it gets that far */
export function runWhen(part: number) {
  let from = 0;
  let to = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (from + to) / 2;
    if (runEase(mid) < part) from = mid;
    else to = mid;
  }
  return to;
}

/** Where things are seen, for a window: the same track as the page's (scenes.ts, sprint) */
export interface TrackView {
  /** The line everything goes to, far away */
  eye: number;
  /** The tile's feet */
  foot: number;
  /** How far the track is seen */
  far: number;
}
/** Something `z` views ahead of the tile: how big and how much lower or
 *  higher than at its feet, and how clear (it comes out of the light, and
 *  goes as soon as it's left behind: any later, it crossed the tile) */
export function seenAt(z: number, { eye, foot, far }: TrackView) {
  const near = Math.max(-0.6, z);
  const scale = 1 / (1 + near);
  const dim = (v: number) => Math.min(1, Math.max(0, v));
  return {
    scale,
    y: (foot - eye) * (scale - 1),
    opacity: z >= 0 ? dim((far - z) / (far * 0.3)) : dim((z + 0.2) / 0.2),
  };
}
