import { useMemo } from "react";

import type ShuffledWordObjectType from "../types/ShuffledWordObject";

/** A letter shown in a word not found yet (same shape as INFINITO's hints) */
export interface GiftHint {
  word: string;
  index: number;
}

/** How many words show the gift letter (before December 2026, always) */
export const GIFT_WORDS = 6;
/** By board since December 2026: 5 words on a 12-word board (the
 *  smallest) up to 15 on a 24-word one (the biggest), in proportion */
export const GIFT_MIN = 5;
export const GIFT_MAX = 15;
export const giftCount = (boardWords: number) =>
  Math.max(
    GIFT_MIN,
    Math.min(GIFT_MAX, Math.round(GIFT_MIN + ((boardWords - 12) * (GIFT_MAX - GIFT_MIN)) / 12)),
  );

// Small seeded generator: the same board gives the same gift on every device
// (rooms, the daily challenge)
export function seeded(seed: string) {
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
  // The letter in the most words first; if it isn't in enough of them, the
  // next one fills the rest (other words: one gift letter a word)
  const out: GiftHint[] = [];
  const used = new Set<string>();
  for (const { l: letter } of order) {
    if (out.length >= count) break;
    const pool = sorted
      .filter((w) => !used.has(w) && w.toLowerCase().includes(letter))
      .map((w) => ({ w, r: rand() }))
      .sort((a, b) => a.r - b.r)
      .slice(0, count - out.length);
    for (const { w } of pool) {
      const places = [...w.toLowerCase()].flatMap((c, i) => (c === letter ? [i] : []));
      out.push({ word: w, index: places[Math.floor(rand() * places.length)] });
      used.add(w);
    }
  }
  return out;
}

/**
 * The round's gift letters, joined to the hints the mode already gives
 * (INFINITO's). Chosen once per board: a letter going dark, hidden or
 * stolen later doesn't move them (they only add up, never swap). A hint
 * given stays on screen until its word is found, also when its letter goes
 * dark or is RELÁMPAGO's; only the hidden and the fake letters are never
 * shown
 */
export function useGiftHints(
  tiles: Pick<ShuffledWordObjectType, "letter" | "isHidden" | "isDark" | "isFake" | "isLightning">[] | undefined,
  words: { word: string }[],
  extra: GiftHint[] | undefined,
  /** The round has the hidden-letter challenge: every board marks a tile
   *  as hidden, but it is only a secret when the challenge is on */
  hiddenOn = true,
  /** BABEL: 2×1 doubles the words (×2, ×3), Venda takes the gift away (0) */
  factor = 1,
): GiftHint[] {
  const list = (tiles ?? []).map((t) => (hiddenOn || !t.isHidden ? t : { ...t, isHidden: false }));
  // (the letters only: not which of them is secret right now)
  const tileKey = list
    .map((t) => t.letter)
    .sort()
    .join("");
  const wordKey = words.map((w) => w.word).join(",");
  const gift = useMemo(
    () =>
      giftHints(
        list,
        words.map((w) => w.word),
        Math.min(words.length, Math.round(giftCount(words.length) * factor)),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tileKey, wordKey, hiddenOn, factor],
  );
  // A gift letter that is hidden or fake right now isn't shown while it is
  // (the dark letter moves along the round: its hints stay)
  const secretKey = [
    ...new Set(
      list
        .filter((t) => t.isHidden || t.isFake)
        .map((t) => t.letter.toLowerCase()),
    ),
  ]
    .sort()
    .join("");
  const visible = useMemo(
    () =>
      secretKey
        ? gift.filter((h) => !secretKey.includes(h.word[h.index]?.toLowerCase() ?? ""))
        : gift,
    [gift, secretKey],
  );
  // (the mode's hints never show the hidden or the fake letter either)
  return useMemo(
    () =>
      extra && extra.length > 0
        ? [
            ...visible,
            ...(secretKey
              ? extra.filter((h) => !secretKey.includes(h.word[h.index]?.toLowerCase() ?? ""))
              : extra),
          ]
        : visible,
    [visible, extra, secretKey],
  );
}
