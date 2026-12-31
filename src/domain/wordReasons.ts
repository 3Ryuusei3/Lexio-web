/**
 * Why a word gave more or less than another (its letters, the golden prize,
 * MODO LEXIO, BABEL's cards…): the points screens tell it, for one word or
 * for all of them.
 *
 * Ids: `letters`, `golden`, `goldHint`, `lexio1` / `lexio2` / `lexio3` (the
 * step it was found in), `goldTile` (FICHA DE ORO) and, in BABEL, the card
 * or the source, as in `babel.cards.<id>`.
 */
import type Word from "../types/Word";
import type { WordReason, WordScore, WordScores } from "../types/WordScore";

/** The reasons that say something, the letters first */
export const reasonsOf = (s: WordScore): WordReason[] => s.r ?? [["letters", s.p]];

/** Its reasons, adding up to `p` (rounding goes to the letters); none when
 *  it only has its letters, so it isn't kept nor sent. `goldAt`: its gold
 *  letters (all of them in a golden word); `tileAt`: FICHA DE ORO's */
export function wordScore(p: number, reasons: WordReason[], golden = false, goldAt: number[] = [], tileAt: number[] = []): WordScore {
  const rest = reasons.filter(([id, n]) => id !== "letters" && n !== 0);
  const base: WordScore = {
    p,
    ...(golden ? { g: true } : goldAt.length ? { o: goldAt } : {}),
    ...(tileAt.length ? { x: tileAt } : {}),
  };
  if (!rest.length) return base;
  const letters = p - rest.reduce((sum, [, n]) => sum + n, 0);
  return { ...base, r: [["letters", letters], ...rest] };
}

/** The same word with something more that came later (Rebobinar) */
export function withReason(s: WordScore, id: string, points: number): WordScore {
  const r = reasonsOf(s);
  const had = r.find(([x]) => x === id)?.[1] ?? 0;
  return { ...s, p: s.p + points, r: [...r.filter(([x]) => x !== id), [id, had + points]] };
}

/** CLÁSICO and the daily: each found word's letters and, if it was the golden
 *  one or a golden hint's, its prize (the words carry it themselves) */
export function plainWordScores(words: readonly Word[], points: Record<string, number>): WordScores {
  const out: WordScores = {};
  for (const w of words) {
    if (!w.guessed) continue;
    const letters = [...w.word].reduce((sum, l) => sum + (points[l] ?? 0), 0);
    const bonus = w.bonus ?? 0;
    out[w.word] = wordScore(
      letters + bonus,
      [
        ["letters", letters],
        [w.golden ? "golden" : "goldHint", bonus],
      ],
      w.golden,
      w.goldHintAt,
    );
  }
  return out;
}

export interface ReasonTotal {
  id: string;
  points: number;
  words: { word: string; points: number }[];
}

/** These before the rest, in this order: the letters and MODO LEXIO's steps,
 *  as they are climbed (asked for by the user) */
const FIRST = ["letters", "lexio1", "lexio2", "lexio3"];
const rank = (id: string) => (FIRST.includes(id) ? FIRST.indexOf(id) : FIRST.length);

/** Every reason with what it gave in all and in which words: what adds,
 *  then what takes away, the biggest first (after `FIRST`) */
export function reasonTotals(scores: WordScores) {
  const by = new Map<string, ReasonTotal>();
  for (const [word, s] of Object.entries(scores))
    for (const [id, points] of reasonsOf(s)) {
      const t = by.get(id) ?? { id, points: 0, words: [] };
      t.points += points;
      t.words.push({ word, points });
      by.set(id, t);
    }
  const all = [...by.values()].sort(
    (a, b) => rank(a.id) - rank(b.id) || Math.abs(b.points) - Math.abs(a.points),
  );
  return { adds: all.filter((t) => t.points >= 0), takes: all.filter((t) => t.points < 0) };
}
