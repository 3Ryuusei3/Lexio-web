/**
 * How often each word is found, from the game history: for the admin panel
 * (PALABRAS › ESTADÍSTICA) and scripts/word-stats.ts. A signal to put next to
 * the players' votes when sorting words into FÁCIL / ESTÁNDAR / DIFÍCIL /
 * EXPERTO, never a reason by itself: players forget very common words (a
 * short word among long ones, a plural…), so a low share doesn't mean a word
 * is rare. It changes no list.
 *
 * The words of each board are worked out again with today's dictionaries
 * (same rule as the game: a word of the list made with the board's letters).
 * Boards whose count no longer matches what the game had (`n`: the
 * dictionary changed since) are left out; rooms' boards have no count.
 */
import { canFormWord, countLetters } from "../utils/pickBoard";

export const WORD_LISTS = ["kids", "easy", "medium", "hard"] as const;
export type WordList = (typeof WORD_LISTS)[number];

/** A board as played: difficulty, its word, its count to find, how many
 *  rounds, and how many of them found each word */
export interface PlayedBoard {
  d: string;
  w: string;
  n?: number | null;
  r: number;
  f: Record<string, number>;
}

export interface WordStat {
  word: string;
  /** The easiest list it's in */
  list: WordList | "";
  boards: number;
  found: number;
  rate: number;
  byList: Partial<Record<WordList, [boards: number, found: number]>>;
  /** Worth a look, next to the votes */
  look: "rare" | "common" | null;
}

export interface WordStatsResult {
  words: WordStat[];
  used: number;
  skipped: number;
}

export function computeWordStats(
  boards: PlayedBoard[],
  dict: Record<WordList, string[]>,
  minBoards = 5,
): WordStatsResult {
  const counts = Object.fromEntries(WORD_LISTS.map((l) => [l, dict[l].map(countLetters)])) as Record<
    WordList,
    Record<string, number>[]
  >;
  const easiest = new Map<string, WordList>();
  for (const l of [...WORD_LISTS].reverse()) for (const w of dict[l]) easiest.set(w, l);

  const stats = new Map<string, { boards: number; found: number; byList: WordStat["byList"] }>();
  const possibleCache = new Map<string, string[]>();
  let used = 0;
  let skipped = 0;

  for (const b of boards) {
    const list = (WORD_LISTS as readonly string[]).includes(b.d) ? (b.d as WordList) : null;
    const base = (b.w ?? "").toLowerCase();
    const times = Math.max(0, Math.floor(b.r || 0));
    if (!list || !base || !times) {
      skipped += times;
      continue;
    }
    const key = `${list}|${base}`;
    let possible = possibleCache.get(key);
    if (!possible) {
      const have = countLetters(base);
      possible = dict[list].filter((w, i) => w.length <= base.length && canFormWord(counts[list][i], have));
      possibleCache.set(key, possible);
    }
    if (b.n != null && b.n !== possible.length) {
      skipped += times;
      continue;
    }
    used += times;
    const found = new Map(Object.entries(b.f ?? {}).map(([w, c]) => [w.toLowerCase(), c]));
    for (const w of possible) {
      const got = Math.min(found.get(w) ?? 0, times);
      const s = stats.get(w) ?? { boards: 0, found: 0, byList: {} };
      s.boards += times;
      s.found += got;
      const bl = (s.byList[list] ??= [0, 0]);
      bl[0] += times;
      bl[1] += got;
      stats.set(w, s);
    }
  }

  const words = [...stats]
    .filter(([, s]) => s.boards >= minBoards)
    .map(([word, s]): WordStat => {
      const list = easiest.get(word) ?? "";
      const rate = s.found / s.boards;
      const look =
        (list === "kids" || list === "easy") && rate < 0.15
          ? "rare"
          : (list === "medium" || list === "hard") && rate > 0.6
            ? "common"
            : null;
      return { word, list, ...s, rate, look };
    })
    .sort((a, b) => a.rate - b.rate || b.boards - a.boards);

  return { words, used, skipped };
}
