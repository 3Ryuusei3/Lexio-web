/** After a game, the words to look at: on the TV's result and, in a party
 *  without one, on the phones' */
import useFiestaStore, { type FiestaRunState } from "../../store/useFiestaStore";
import type { FiestaGameId } from "../../modes/fiesta/types";
import { pescaFound, type PescaRound, type PescaX } from "../../modes/fiesta/games2";
import { diezReview, type DiezRound, type DiezX } from "../../modes/fiesta/games11";
import type Word from "../../types/Word";

/** Games whose result lists other words that would have done */
const COULD_HAVE = new Set<FiestaGameId>(["sinLaE", "desorden", "masLarga", "unica"]);
/** …and the ones with no board that list what was written, and by whom */
const FOUND_WORDS = new Set<FiestaGameId>(["derrumbe", "tictac"]);

const byLength = (a: string, b: string) => a.length - b.length || a.localeCompare(b, "es");

/** What could have been found, like a room's lobby: a board game's whole
 *  board (found ones with who), or the words that would have done */
export function reviewOf(
  s: Pick<FiestaRunState, "result" | "players" | "game" | "round" | "play">,
): { words: Word[]; title: string } | null {
  const { result, game } = s;
  if (!result || !game) return null;
  const round = s.round as { board?: unknown[]; valid?: unknown[] } | null;
  // (PESCA keeps its fish, not words)
  const words =
    game === "pesca"
      ? pescaFound(s.round as PescaRound, s.play.x as PescaX | undefined)
      : (s.play.x as { words?: Record<string, number> | string[] } | undefined)?.words;
  const nameOf = (id?: number) => s.players.find((p) => p.id === id)?.name;
  if (Array.isArray(round?.board) && typeof round.board[0] === "string") {
    // (COMPARTIR: a list, found by all of them)
    const list = Array.isArray(words) ? new Set(words) : null;
    const by = list ? undefined : (words as Record<string, number> | undefined);
    return {
      title: "fiesta.result.board",
      words: (round.board as string[]).map((w) => ({
        word: w,
        guessed: list ? list.has(w) : by?.[w] !== undefined,
        guessedByName: nameOf(by?.[w]),
      })),
    };
  }
  if (game === "diez") {
    const list = diezReview(s.round as DiezRound, s.play.x as DiezX, s.players);
    return list.length ? { title: "fiesta.result.found", words: list.sort((a, b) => byLength(a.word, b.word)).slice(-24) } : null;
  }
  if (COULD_HAVE.has(game) && Array.isArray(round?.valid)) {
    const answered = new Set(Object.values(result.players).map((o) => o.label));
    return {
      title: "fiesta.result.couldHave",
      // (MÁS LARGA: its longest ones, the dictionary has many)
      words: [...(round.valid as string[])].sort(byLength).slice(-24).map((w) => ({ word: w, guessed: answered.has(w) })),
    };
  }
  if (FOUND_WORDS.has(game) && words && !Array.isArray(words) && Object.keys(words).length) {
    return {
      title: "fiesta.result.found",
      words: Object.keys(words).sort(byLength).slice(-24).map((w) => ({ word: w, guessed: true, guessedByName: nameOf(words[w]) })),
    };
  }
  return null;
}

/** (once the result is there it doesn't change: read when it shows) */
export const useReview = () => {
  const result = useFiestaStore((s) => s.result);
  return result ? reviewOf(useFiestaStore.getState()) : null;
};
