/**
 * What a room's game leaves in the history (games.data.rounds, see
 * save_sprint_result): each level played, with everyone's words and times.
 * Alone the history recorder (history/recorder) does it, and these are only
 * for the end screen (everything under 0).
 *
 * Whoever runs a lane keeps its levels (LevelLog, by player id): the host in
 * COOPERATIVO, each device its own in VERSUS, which sends them to the host.
 */
import type { Lane, SprintBoard } from "./engine";

/** Words that aren't on the board: how many are kept, a player and level */
const MAX_MISSES = 10;
const MAX_MISS_LENGTH = 15;
/** Levels nobody will reach (the server cuts there too) */
export const MAX_LEVELS = 50;

type ByPlayer<T> = Record<string, T>;

/** One level played. Times: ms of its clock */
export interface LevelLog {
  /** Board word, words on it, words asked for */
  w: string;
  n: number;
  g: number;
  /** Words found, in order, and when */
  p: ByPlayer<string[]>;
  ts: ByPlayer<number[]>;
  /** Words written that weren't there */
  x?: ByPlayer<string[]>;
  /** How long it took (or lasted, the last one), and its points, the
   *  bonus included */
  e: number;
  s: number;
}

/** Another word that isn't on the board (the same list if it isn't kept) */
export function withMiss(misses: ByPlayer<string[]>, player: number, raw: string): ByPlayer<string[]> {
  const word = raw.trim().toLowerCase();
  const list = misses[player] ?? [];
  if (!word || word.length > MAX_MISS_LENGTH || list.length >= MAX_MISSES || list.includes(word)) return misses;
  return { ...misses, [player]: [...list, word] };
}

/** The level that has just ended (passed, or left unfinished by the clock).
 *  `me`: whose lane it is, for the words that don't say who wrote them */
export function levelLog(
  board: SprintBoard,
  before: Lane,
  after: Lane,
  goal: number,
  me: number,
  misses: ByPlayer<string[]>,
): LevelLog {
  const p: ByPlayer<string[]> = {};
  const ts: ByPlayer<number[]> = {};
  for (const f of after.found) {
    const by = f.by ?? me;
    (p[by] ??= []).push(f.word);
    (ts[by] ??= []).push(Math.max(0, Math.round(f.at)));
  }
  return {
    w: board.word,
    n: board.words.length,
    g: goal,
    p,
    ts,
    ...(Object.keys(misses).length ? { x: misses } : {}),
    e: Math.max(0, Math.round(before.leftMs - after.leftMs)),
    s: Math.max(0, Math.round(after.banked - before.banked)),
  };
}

/** A round as the history keeps it: VERSUS, `es` / `ps` = each one's time
 *  and points on that board; COOPERATIVO, `e` / `s`, the group's */
export interface RoomLevel extends Omit<LevelLog, "e" | "s"> {
  e?: number;
  s?: number;
  es?: ByPlayer<number>;
  ps?: ByPlayer<number>;
}

/** VERSUS: everyone's levels together, board by board */
export function versusLevels(logs: Record<number, LevelLog[]>): RoomLevel[] {
  const rounds: RoomLevel[] = [];
  for (const [id, levels] of Object.entries(logs)) {
    levels.slice(0, MAX_LEVELS).forEach((l, i) => {
      const r = (rounds[i] ??= { w: l.w, n: l.n, g: l.g, p: {}, ts: {}, es: {}, ps: {} });
      // (not the same board: another game's)
      if (r.w !== l.w) return;
      Object.assign(r.p, l.p);
      Object.assign(r.ts, l.ts);
      if (l.x) r.x = { ...r.x, ...l.x };
      r.es![id] = l.e;
      r.ps![id] = l.s;
    });
  }
  return rounds.filter(Boolean);
}
