/**
 * A saved game's rounds, read the same way in the player's HISTORIAL and in
 * the admin's page of a game: whose each word is, what a round scored, what
 * each of BABEL's floors added.
 */
import type { WordScores } from "../types/WordScore";
import type { HistoryRoomRound, HistoryRound } from "../services/gameHistory";
import { computeEffects, type OwnedCard } from "../modes/babel/cards";
import { runPoints, type FloorResult } from "../modes/babel/economy";

export type AnyRound = HistoryRound | HistoryRoomRound;

/** A round's words, seen from a seat (none: everyone's are the others') */
export function roundWords(round: AnyRound, seat?: number) {
  if ("f" in round)
    return {
      mine: round.f,
      others: [] as string[],
      all: round.f.length,
      // (SPRINT: of the ones the level asked for)
      total: round.g ?? round.n,
    };
  const p = round.p ?? {};
  const mine = seat != null ? (p[String(seat)] ?? []) : [];
  const others = [
    ...new Set(
      Object.entries(p)
        .filter(([s]) => s !== String(seat))
        .flatMap(([, w]) => w),
    ),
  ].filter((w) => !mine.includes(w));
  return {
    mine,
    others,
    // (SPRINT, VERSUS: each one had to find them all alone)
    all: round.es ? mine.length : mine.length + others.length,
    total: round.g as number | undefined,
  };
}

/** What a round scored: the seat's, or the group's. With every word's points
 *  (`q`), at least their sum: INFINITO's `p` are the goal's, without what
 *  MODO LEXIO gave, and the words beside it said more */
export function roundPoints(round: AnyRound, seat?: number) {
  if ("f" in round)
    return round.q ? Math.max(round.p ?? 0, round.q.reduce((n, p) => n + p, 0)) : round.p;
  return round.ps ? (seat != null ? round.ps[String(seat)] : undefined) : round.s;
}

/** (SPRINT, VERSUS: the levels others reached and the seat didn't aren't its) */
export const reachedRound = (round: AnyRound, seat?: number) =>
  "f" in round || !round.es || seat == null || String(seat) in round.es;

/** The next round with a board that way (null: there is none) */
export function stepRound(rounds: AnyRound[], from: number, dir: -1 | 1, seat?: number) {
  for (let j = from + dir; j >= 0 && j < rounds.length; j += dir)
    if (rounds[j]?.w && reachedRound(rounds[j], seat)) return j;
  return null;
}

/** BABEL: what each floor added to the score, with its multipliers */
export function babelFloorPoints(floors: FloorResult[], cards: OwnedCard[]) {
  const effects = computeEffects(cards);
  return floors.map((_, i) =>
    Math.round(runPoints(floors.slice(0, i + 1), effects) - runPoints(floors.slice(0, i), effects)),
  );
}

/** What a finished (or left) BABEL / INFINITO kept about its points */
export function babelOf(details: unknown) {
  const d = (details ?? {}) as { cards?: OwnedCard[]; floors?: FloorResult[] };
  return {
    cards: Array.isArray(d.cards) ? d.cards.filter((c) => !!c?.id) : [],
    floors: Array.isArray(d.floors) ? d.floors.filter((f) => typeof f?.floor === "number") : [],
  };
}

/** What each word gave, if the round kept it (solo games since December 2026) */
export function roundScores(round: AnyRound): WordScores | undefined {
  if (!("f" in round) || !round.q || round.q.length !== round.f.length) return undefined;
  const { f, q, y } = round;
  return Object.fromEntries(f.map((w, i) => [w.toLowerCase(), { p: q[i], ...(y?.includes(w) ? { g: true } : {}) }]));
}
