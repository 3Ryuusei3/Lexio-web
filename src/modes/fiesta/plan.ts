/**
 * The shape of a party: N games, short and long taking turns (a short one
 * first, to warm up). The roulette shows each one before it starts.
 */
import { gamesFor } from "./catalog";
import { GAMES } from "./registry";
import { ALL_GAMES, type FiestaGameId, type FiestaList, type FiestaTeam } from "./types";
import { shuffle, type Rng } from "./words";

export { gamesFor };

/** Quickest speed (the games get faster as the party goes on) */
export const MAX_SPEED = 4;

/** How a game scores in this party */
export function teamFor(game: FiestaGameId, list: FiestaList): FiestaTeam {
  if (list === "mezcla" || list === "custom") return GAMES[game].defaultTeam;
  return GAMES[game].teams.includes(list) ? list : GAMES[game].defaultTeam;
}

/** Games played before (earlier parties): how many times each */
export type PlayedCounts = Partial<Record<FiestaGameId, number>>;

/** Draws games from a bag: every game before any repeats, never the same
 *  twice in a row. The first bag starts with the games played least in
 *  earlier parties (in random order among equals); each lap after it is a
 *  new shuffle, so every game comes up as often as the rest */
function bag(ids: FiestaGameId[], rng: Rng, played: PlayedCounts = {}) {
  let pool: FiestaGameId[] = [];
  let last: FiestaGameId | null = null;
  let first = true;
  return (): FiestaGameId | null => {
    if (!ids.length) return null;
    if (!pool.length) {
      pool = shuffle(ids, rng);
      if (first) pool.sort((a, b) => (played[a] ?? 0) - (played[b] ?? 0));
      first = false;
      if (pool.length > 1 && pool[0] === last) pool.push(pool.shift()!);
    }
    last = pool.shift()!;
    return last;
  };
}

/** Every game of the list once: the short ones spread among the long ones
 *  (there are fewer; one first, to warm up) */
function everyGame(shorts: FiestaGameId[], longs: FiestaGameId[], rng: Rng, played: PlayedCounts): FiestaGameId[] {
  const inOrder = (ids: FiestaGameId[]) => {
    const next = bag(ids, rng, played);
    return ids.map((_, i) => ({ game: next()!, at: i / ids.length }));
  };
  return [...inOrder(shorts), ...inOrder(longs)].sort((a, b) => a.at - b.at).map((x) => x.game);
}

/** The whole party: `count` games, short and long taking turns (ALL_GAMES:
 *  each one of the list, once) */
export function buildPlan(
  count: number,
  list: FiestaList,
  rng: Rng,
  played: PlayedCounts = {},
  picked: FiestaGameId[] = [],
  players?: number,
  phones?: boolean,
): FiestaGameId[] {
  const shortIds = gamesFor(list, "short", picked, players, phones);
  const longIds = gamesFor(list, "long", picked, players, phones);
  if (count === ALL_GAMES) return everyGame(shortIds, longIds, rng, played);
  const shorts = bag(shortIds, rng, played);
  const longs = bag(longIds, rng, played);
  const plan: FiestaGameId[] = [];
  for (let i = 0; i < count; i++) {
    const game = (i % 2 === 0 ? shorts() : longs()) ?? shorts() ?? longs();
    if (game) plan.push(game);
  }
  return plan;
}

/** The party speeds up by quarters (1 → 4) */
export function speedAt(count: number, index: number): number {
  if (count <= 1) return 1;
  return Math.min(MAX_SPEED, 1 + Math.floor((MAX_SPEED * index) / count));
}

/** "¡MÁS RÁPIDO!" when the speed goes up */
export const startsFaster = (count: number, index: number) =>
  index > 0 && speedAt(count, index) > speedAt(count, index - 1);
