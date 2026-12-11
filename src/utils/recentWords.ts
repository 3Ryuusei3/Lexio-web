/**
 * The words of the boards played lately, in any mode and across games (this
 * device): a new board prefers words not seen in them, so the same hidden
 * words don't keep coming back. Only the last ones are kept.
 */
const KEY = "woses-recent-words";
const MAX = 900;

let cache: string[] | null = null;

function read(): string[] {
  if (cache) return cache;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    cache = Array.isArray(raw) ? raw.filter((w) => typeof w === "string") : [];
  } catch {
    cache = [];
  }
  return cache;
}

/** Words seen in recent boards (board words and the words to find) */
export const recentWords = (): Set<string> => new Set(read());

/** A board was dealt: its word and its list join the recent ones */
export function rememberBoard(word: string, list: string[]) {
  const add = [word, ...list].map((w) => w.toLowerCase());
  const next = [...read().filter((w) => !add.includes(w)), ...add].slice(-MAX);
  cache = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage full or blocked: this session still remembers */
  }
}
