/**
 * Every other word there is, for FIESTA: the ones none of the game's lists
 * has ("marino"), so that whatever word somebody thinks of counts
 * (src/scripts/generateFullWords.cjs). Only a FIESTA's host loads it.
 */
const LOADERS = {
  es: () => import("./es-full.json"),
  en: () => import("./en-full.json"),
};

/** Each word: how many letters it shares with the one before, and the rest */
export function unpackWords(packed: string): string[] {
  let prev = "";
  return (packed.match(/\d\D+/g) ?? []).map((k) => (prev = prev.slice(0, Number(k[0])) + k.slice(1)));
}

export const loadFullWords = (language: "es" | "en"): Promise<string[]> =>
  LOADERS[language]().then((m) => unpackWords(m.default.packed));
