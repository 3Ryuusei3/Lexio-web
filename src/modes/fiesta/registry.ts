/** Every FIESTA game, by id */
import { correcta, desorden, existe, intrusa, rellena, type GameDef } from "./games";
import { bailan, compartir, masLarga, mentira, patata, pesca, sinLaE } from "./games2";
import { enOrden, memoriza } from "./games3";
import { ahorcado } from "./games4";
import { destapa, escalera, lexidle, parejas } from "./games5";
import { farol, telepatia, unica, type FarolRound } from "./games6";
import { derrumbe, tictac } from "./games7";
import { falso, type FalsoRound } from "./games8";
import { sopa } from "./games9";
import { cuenta, gritos, abecedario } from "./games10";
import { diez } from "./games11";
import type { FiestaGameId } from "./types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const GAMES: Record<FiestaGameId, GameDef<any>> = {
  existe,
  intrusa,
  desorden,
  rellena,
  sinLaE,
  correcta,
  memoriza,
  enOrden,
  bailan,
  patata,
  masLarga,
  tictac,
  mentira,
  compartir,
  pesca,
  ahorcado,
  destapa,
  escalera,
  lexidle,
  parejas,
  unica,
  telepatia,
  farol,
  derrumbe,
  falso,
  sopa,
  cuenta,
  abecedario,
  gritos,
  diez,
};

const STRINGS = (v: unknown): string[] => (Array.isArray(v) ? v.filter((w): w is string => typeof w === "string") : []);

/**
 * The words a round shows or asks for (they join the ones seen lately, which
 * every mode avoids): its own word or words, or its whole board. ¿EXISTE?'s
 * made-up ones don't count, nor RELLENA's holes or PESCA's bad fish.
 */
export function wordsOfRound(game: FiestaGameId, round: unknown): string[] {
  const r = (round ?? {}) as Record<string, unknown>;
  switch (game) {
    case "existe":
      return r.real ? STRINGS([r.word]) : [];
    case "intrusa":
      return STRINGS(r.options);
    case "correcta":
      return [...STRINGS(r.options), ...((r.board as { word: string }[] | undefined) ?? []).map((w) => w.word)];
    case "escalera":
      return STRINGS([r.start, r.target]);
    case "parejas":
      return ((r.pairs as string[][] | undefined) ?? []).flat();
    case "farol":
      return ((round ?? {}) as Partial<FarolRound>).turns?.map((k) => k.word) ?? [];
    case "falso":
      return ((round ?? {}) as Partial<FalsoRound>).boards?.flatMap((b) => b.words.filter((_, i) => !b.fakes.includes(i))) ?? [];
    case "sinLaE":
    case "unica":
    case "masLarga":
    case "tictac":
    case "cuenta":
      // (no board: any of them would do)
      return STRINGS(r.valid);
    case "abecedario":
      return STRINGS(r.words);
    case "gritos":
      // (the ones that surely come out; the rest of its bank may not)
      return STRINGS(r.bank).slice(0, 40);
    case "rellena":
    case "diez":
      // (DIEZ LETRAS: letters at random, no word was picked)
      return [];
    default:
      return Array.isArray(r.board) ? STRINGS(r.board) : STRINGS([r.word]);
  }
}

// The lists live in ./catalog (the room screens use them without the games)
export { LONG_GAMES, PLAYABLE_GAMES, SHORT_GAMES } from "./catalog";
