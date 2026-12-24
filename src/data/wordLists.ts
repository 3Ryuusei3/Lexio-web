import { create } from "zustand";

/**
 * The dictionaries (≈1.2 MB together) load on demand, each in its own file:
 * the app starts without them and only fetches the one being played (the
 * start screen asks for it already, so it's in by the time a game starts).
 */
export type WordListKey =
  | "es-kids"
  | "es-easy"
  | "es-medium"
  | "es-hard"
  | "en-kids"
  | "en-easy"
  | "en-medium"
  | "en-hard"
  | "es-real"
  | "en-real";

const LOADERS: Record<WordListKey, () => Promise<{ default: { words: string[] } }>> = {
  // FÁCIL: the best-known words of Estándar (src/scripts/generateKidsWords.py)
  "es-kids": () => import("./kids.json"),
  "es-easy": () => import("./easy.json"),
  "es-medium": () => import("./medium.json"),
  "es-hard": () => import("./hard.json"),
  // English: SCOWL + word frequencies (src/scripts/generateEnglishWords.cjs)
  "en-kids": () => import("./en-kids.json"),
  "en-easy": () => import("./en-easy.json"),
  "en-medium": () => import("./en-medium.json"),
  "en-hard": () => import("./en-hard.json"),
  // Real words the dictionaries don't have, only so that FIESTA never calls
  // one made up (src/scripts/generateRealWords.cjs)
  "es-real": () => import("./es-real.json"),
  "en-real": () => import("./en-real.json"),
};

export const useWordLists = create<{ lists: Partial<Record<WordListKey, string[]>> }>()(
  () => ({ lists: {} }),
);

const pending = new Map<WordListKey, Promise<string[]>>();

/** Loads one (once); resolves with its words */
export function loadWordList(key: WordListKey): Promise<string[]> {
  const ready = useWordLists.getState().lists[key];
  if (ready) return Promise.resolve(ready);
  let p = pending.get(key);
  if (!p) {
    p = LOADERS[key]()
      .then((m) => {
        const words = m.default.words;
        useWordLists.setState((s) => ({ lists: { ...s.lists, [key]: words } }));
        return words;
      })
      .catch((e) => {
        pending.delete(key); // try again next time
        throw e;
      });
    pending.set(key, p);
  }
  return p;
}
