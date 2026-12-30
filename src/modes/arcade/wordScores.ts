/**
 * INFINITO arcade: what each word of the round gave, with its golden prize
 * and what multiplied it in, and what the level gave besides the words. All
 * of it adds up to the round's total (tested).
 */
import { wordScore } from "../../domain/wordReasons";
import type { WordScores } from "../../types/WordScore";
import type { RoundOutcome } from "./run";

export function arcadeWordScores(
  words: readonly string[],
  /** Its letters and its golden prize */
  wordPoints: (word: string) => number,
  /** MODO LEXIO's and FICHA DE ORO's, together */
  multipliers: Record<string, number>,
  golden: readonly string[],
  /** To tell where they come from */
  from: {
    letters: (word: string) => number;
    /** The LEXIO step each word was found in */
    tiers: Record<string, number>;
    /** FICHA DE ORO's letter, only if the era has the rule (every board has
     *  an X tile, but without it it doubles nothing) */
    tile: string | null;
    /** The golden hints given */
    goldHints?: readonly { word: string; index: number }[];
  },
): WordScores {
  const out: WordScores = {};
  for (const w of words) {
    const base = wordPoints(w);
    const x = multipliers[w] ?? 1;
    const p = base + Math.round(base * (x - 1));
    const onTile = !!from.tile && w.includes(from.tile);
    const lexioX = onTile ? x / 2 : x;
    const lexio = Math.round(base * (lexioX - 1));
    const letters = from.letters(w);
    out[w] = wordScore(
      p,
      [
        ["letters", letters],
        [golden.includes(w) ? "golden" : "goldHint", base - letters],
        [`lexio${from.tiers[w] ?? 1}`, lexio, lexioX],
        ["goldTile", p - base - lexio, 2],
      ],
      golden.includes(w),
      [...w].flatMap((_, i) => (from.goldHints?.some((h) => h.word === w && h.index === i) ? [i] : [])),
      [...w].flatMap((l, i) => (l === from.tile ? [i] : [])),
    );
  }
  return out;
}

export interface LevelExtra {
  key: "speed" | "challenges" | "board" | "level";
  value: number;
}

/** What a level gave besides its words, the ones that gave something */
export const levelExtras = ({ points: p }: Pick<RoundOutcome, "points">): LevelExtra[] =>
  [
    { key: "speed" as const, value: p.speed },
    { key: "challenges" as const, value: p.challenges + p.challenge },
    { key: "board" as const, value: p.quality + (p.perfect ?? 0) },
    { key: "level" as const, value: p.level + p.threshold },
  ].filter((x) => x.value !== 0);
