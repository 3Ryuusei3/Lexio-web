/**
 * The shape of a party: N games, short and long taking turns (a short one
 * first, to warm up). The roulette shows each one before it starts.
 */
import { GAMES, LONG_GAMES, SHORT_GAMES } from "./registry";
import { MIN_CUSTOM_GAMES, type FiestaGameId, type FiestaList, type FiestaTeam } from "./types";
import { shuffle, type Rng } from "./words";

/** Quickest speed (the games get faster as the party goes on) */
export const MAX_SPEED = 4;

/** A custom list with too few games plays as a mix (it shouldn't happen:
 *  the picker asks for at least MIN_CUSTOM_GAMES) */
export const usableCustom = (list: FiestaList, picked: FiestaGameId[] = []) =>
  list === "custom" && picked.filter((id) => id in GAMES && !GAMES[id].retired).length >= MIN_CUSTOM_GAMES;

/** Games a list can play (custom: the ones picked) */
export function gamesFor(list: FiestaList, kind?: "short" | "long", picked: FiestaGameId[] = []): FiestaGameId[] {
  const ids = kind === "short" ? SHORT_GAMES : kind === "long" ? LONG_GAMES : [...SHORT_GAMES, ...LONG_GAMES];
  if (list === "custom") return usableCustom(list, picked) ? ids.filter((id) => picked.includes(id)) : ids;
  if (list === "mezcla") return ids;
  return ids.filter((id) => GAMES[id].teams.includes(list));
}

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

/** The whole party: `count` games, short and long taking turns */
export function buildPlan(
  count: number,
  list: FiestaList,
  rng: Rng,
  played: PlayedCounts = {},
  picked: FiestaGameId[] = [],
): FiestaGameId[] {
  const shorts = bag(gamesFor(list, "short", picked), rng, played);
  const longs = bag(gamesFor(list, "long", picked), rng, played);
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
