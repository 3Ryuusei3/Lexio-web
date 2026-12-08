import { useMemo } from "react";

import type ShuffledWordObjectType from "../types/ShuffledWordObject";

/** A letter shown in a word not found yet (same shape as INFINITO's hints) */
export interface GiftHint {
  word: string;
  index: number;
}

/** How many words show the gift letter */
export const GIFT_WORDS = 4;

// Small seeded generator: the same board gives the same gift on every device
// (rooms, the daily challenge)
function seeded(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

/**
 * Every round starts with one of the board's letters already placed in
 * GIFT_WORDS words. Never a letter a rule keeps secret or marks: the hidden
 * one, the dark one, the fake one, RELÁMPAGO's (nor any letter equal to
 * them, which would give them away). The letter in the most words wins (ties
 * by the seed); in each word, one of its places.
 */
export function giftHints(
  tiles: Pick<ShuffledWordObjectType, "letter" | "isHidden" | "isDark" | "isFake" | "isLightning">[],
  words: string[],
  count: number = GIFT_WORDS,
): GiftHint[] {
  if (tiles.length === 0 || words.length === 0 || count <= 0) return [];
  const secret = new Set(
    tiles.filter((t) => t.isHidden || t.isDark || t.isFake || t.isLightning).map((t) => t.letter.toLowerCase()),
  );
  const letters = [
    ...new Set(tiles.map((t) => t.letter.toLowerCase()).filter((l) => !secret.has(l))),
  ].sort();
  if (letters.length === 0) return [];
  const sorted = [...words].sort();
  const rand = seeded(sorted.join(","));
  const order = letters
    .map((l) => ({ l, n: sorted.filter((w) => w.toLowerCase().includes(l)).length, r: rand() }))
    .sort((a, b) => b.n - a.n || a.r - b.r);
  const letter = order[0].l;
  const pool = sorted
    .filter((w) => w.toLowerCase().includes(letter))
    .map((w) => ({ w, r: rand() }))
    .sort((a, b) => a.r - b.r)
    .slice(0, count);
  return pool.map(({ w }) => {
    const places = [...w.toLowerCase()].flatMap((c, i) => (c === letter ? [i] : []));
    return { word: w, index: places[Math.floor(rand() * places.length)] };
  });
}

/**
 * The round's gift letters, joined to the hints the mode already gives
 * (INFINITO's). Only recomputed when the board's letters or its secret ones
 * change, not on every shuffle.
 */
export function useGiftHints(
  tiles: Pick<ShuffledWordObjectType, "letter" | "isHidden" | "isDark" | "isFake" | "isLightning">[] | undefined,
  words: { word: string }[],
  extra: GiftHint[] | undefined,
): GiftHint[] {
  const list = tiles ?? [];
  const tileKey = list
    .map((t) => `${t.letter}${t.isHidden || t.isDark || t.isFake || t.isLightning ? "*" : ""}`)
    .sort()
    .join("");
  const wordKey = words.map((w) => w.word).join(",");
  const gift = useMemo(
    () => giftHints(list, words.map((w) => w.word)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tileKey, wordKey],
  );
  return useMemo(() => (extra && extra.length > 0 ? [...gift, ...extra] : gift), [gift, extra]);
}
