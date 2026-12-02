/**
 * BABEL special tiles: from floor 2, one or two letters of the board are
 * special (a mark on the tile, nothing else on screen). Every word found
 * with that letter gives, on top:
 *  - ×2: its points again
 *  - $: a coin
 *  - +2 s: two seconds
 * Floors 2–5: one tile; 6–9: two (different kinds); the boss: none; the
 * event's extra floor: a coin tile. The host draws them; a room's screens
 * see the same (run state).
 */
import type ShuffledWordObjectType from "../../types/ShuffledWordObject";
import type { TileSpecial } from "../../types/ShuffledWordObject";
import { BOSS_FLOOR } from "./floors";

export type SpecialTile = { letter: string; kind: TileSpecial };

/** Seconds a +2 s tile gives per word */
export const TILE_SECONDS = 2;
/** Coins a $ tile gives per word */
export const TILE_COINS = 1;
/** The ×2 tile's points in the floor's score (its row) */
export const TILE_X2_ID = "tileX2";

const KIND_WEIGHT: Record<TileSpecial, number> = { x2: 40, coin: 35, time: 25 };

export function tilesForFloor(floor: number, bonusFloor: boolean, extra = 0): number {
  if (bonusFloor) return 1;
  if (floor <= 1 || floor >= BOSS_FLOOR) return 0;
  // (+ the elite floors' bonus: one more on every floor that has them)
  return (floor >= 6 ? 2 : 1) + extra;
}

const pickKind = (exclude: TileSpecial[], rand: () => number): TileSpecial => {
  const all = Object.keys(KIND_WEIGHT) as TileSpecial[];
  // Different kinds while there are; then any
  const unused = all.filter((k) => !exclude.includes(k));
  const kinds = unused.length ? unused : all;
  const total = kinds.reduce((s, k) => s + KIND_WEIGHT[k], 0);
  let r = rand() * total;
  for (const k of kinds) {
    r -= KIND_WEIGHT[k];
    if (r <= 0) return k;
  }
  return kinds[kinds.length - 1];
};

/**
 * The floor's special tiles: letters of the word (never the hidden one),
 * preferably ones that are in some of the words but not most (15–60 %): a
 * tile worth looking for, not one that comes by itself.
 */
export function drawSpecialTiles(
  word: string,
  hiddenIndex: number,
  possibleWords: string[],
  count: number,
  bonusFloor = false,
  rand: () => number = Math.random,
): SpecialTile[] {
  if (count <= 0 || !word) return [];
  const hidden = word[hiddenIndex];
  const letters = [...new Set(word.split(""))].filter((l) => l !== hidden);
  if (letters.length === 0) return [];
  const share = (l: string) =>
    possibleWords.length ? possibleWords.filter((w) => w.includes(l)).length / possibleWords.length : 0;
  const good = letters.filter((l) => share(l) >= 0.15 && share(l) <= 0.6);
  const pool = [...(good.length >= count ? good : letters)];
  const tiles: SpecialTile[] = [];
  while (tiles.length < count && pool.length > 0) {
    const letter = pool.splice(Math.floor(rand() * pool.length), 1)[0];
    const kind: TileSpecial = bonusFloor
      ? "coin"
      : pickKind(
          tiles.map((t) => t.kind),
          rand,
        );
    tiles.push({ letter, kind });
  }
  return tiles;
}

/** The board with its special tiles marked (the first tile of each letter,
 *  never the fake or the hidden one) */
export function markSpecialTiles(
  letters: ShuffledWordObjectType[],
  tiles: SpecialTile[] | null,
): ShuffledWordObjectType[] {
  if (!tiles || tiles.length === 0) return letters;
  const left = new Map(tiles.map((t) => [t.letter, t.kind]));
  return letters.map((l) => {
    const kind = !l.isFake && !l.isHidden ? left.get(l.letter) : undefined;
    if (!kind) return l.special ? { ...l, special: undefined } : l;
    left.delete(l.letter);
    return { ...l, special: kind };
  });
}

/** What the special tiles give for one word */
export function tileRewards(word: string, tiles: SpecialTile[] | null) {
  let double = false;
  let coins = 0;
  let seconds = 0;
  for (const t of tiles ?? []) {
    if (!word.includes(t.letter)) continue;
    if (t.kind === "x2") double = true;
    else if (t.kind === "coin") coins += TILE_COINS;
    else seconds += TILE_SECONDS;
  }
  return { double, coins, seconds };
}
