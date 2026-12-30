/**
 * What was put in in each round of a FIESTA game: the board, what each one
 * wrote, tapped or voted, when, and why it wasn't good. It says what works
 * and what doesn't in each game (domain/fiestaRounds, the admin page).
 *
 * The main screen notes it as the party goes, comparing each state with the
 * one before (`track` in the store: not sent to the phones), and sends it
 * when the game ends (saveFiestaGame, table fiesta_games). Not in practice
 * rounds nor in a trial party.
 */
import type { FiestaRunState } from "../../store/useFiestaStore";
import type { CorrectaRound, ExisteRound, IntrusaRound, PlayState, RellenaRound } from "./games";
import type { MasLargaRound, PescaRound, PescaX } from "./games2";
import type { EnOrdenX } from "./games3";
import type { EscaleraRound, ParejasRound, ParejasX } from "./games5";
import type { FarolRound, FarolX, TelepatiaRound } from "./games6";
import type { TictacRound } from "./games7";
import type { FalsoRound, FalsoX } from "./games8";
import type { AbecedarioRound, AbecedarioX, CuentaRound } from "./games10";
import { diezHand, type DiezRound, type DiezX } from "./games11";
import type { FiestaGameId } from "./types";
import { isWord, type Attempt } from "./words";

/** What was put in, ms into the round and, if it wasn't good, why: a Refusal
 *  or one of
 *    misfit  a real word, but not one of that round (its letters don't make
 *            it, it isn't the one asked for…)
 *    wrong   the wrong answer, vote, fish or button
 *    early   ABECEDARIO: laid before its turn */
export type Try = [what: string, ms: number] | [what: string, ms: number, why: string];

export interface RoundDetail {
  /** What was on the screens: the board, the options or the letters */
  w?: string[];
  /** The answer, when `w` doesn't say it */
  s?: string;
  /** The team made it / somebody got it right (1) or not (0) */
  ok: 0 | 1;
  /** How long it was played (ms) */
  ms: number;
  /** Points of each player (by their id in the room): everyone who played */
  p: Record<string, number>;
  /** What each one put in, in order (nobody who did nothing) */
  a?: Record<string, Try[]>;
  /** Who neither put anything in nor got anything out of it */
  no?: number[];
}

/** One game, as it's sent */
export interface GameDetail {
  /** "juntos" / "todos" */
  t: string;
  /** Together: full / half / none */
  lv?: string;
  r: RoundDetail[];
}

/** The round being played */
export interface OpenRound {
  /** When it started (the main screen's clock) */
  at: number;
  a: Record<string, Try[]>;
}

const MAX_TRIES = 40;
const MAX_LEN = 24;

/** One answer each: the last one counts */
const ONE_ANSWER: FiestaGameId[] = ["existe", "intrusa", "rellena", "correcta"];

const joined = (letters: string[]) => [letters.join("")];

/** What the round showed, and its answer */
export function shownIn(game: FiestaGameId, round: unknown, play?: PlayState): Pick<RoundDetail, "w" | "s"> {
  switch (game) {
    case "existe": {
      const r = round as ExisteRound;
      return { w: [r.word], s: r.real ? "yes" : "no" };
    }
    case "intrusa": {
      const r = round as IntrusaRound;
      return { w: r.options, s: r.options[r.intruder] };
    }
    case "correcta": {
      const r = round as CorrectaRound;
      return { w: r.options, s: r.options[r.right] };
    }
    case "rellena": {
      const r = round as RellenaRound;
      return { w: [r.pattern], s: r.valid.join(" ") };
    }
    case "masLarga": {
      const r = round as MasLargaRound;
      return { w: joined(r.letters), s: r.longestWord };
    }
    case "cuenta": {
      const r = round as CuentaRound;
      return { w: joined(r.letters), s: String(r.target) };
    }
    case "tictac": {
      const r = round as TictacRound;
      return { w: joined(r.letters), s: r.orders.map((o) => `${o.k}${o.v === undefined ? "" : `:${o.v}`}`).join(" ") };
    }
    case "escalera": {
      const r = round as EscaleraRound;
      return { w: [r.start, r.target], s: String(r.min) };
    }
    case "parejas":
      return { w: (round as ParejasRound).pairs.map((p) => p.join("/")) };
    case "telepatia":
      return { w: [(round as TelepatiaRound).start] };
    case "farol":
      return { w: (round as FarolRound).turns.map((k) => k.word) };
    case "falso": {
      const { boards } = round as FalsoRound;
      return { w: boards.flatMap((b) => b.words), s: boards.flatMap((b) => b.fakes.map((i) => b.words[i])).join(" ") };
    }
    case "diez": {
      // (the letters that came out, of the ones that could have)
      const x = play?.x as DiezX | undefined;
      const hands = (x?.vowels ?? []).map((_, t) => diezHand(round as DiezRound, x!, t)!);
      return { w: hands.map((h) => h.letters), s: hands.map((h) => h.best).join(" ") };
    }
    case "abecedario":
      return { w: (round as AbecedarioRound).words };
    case "sinLaE":
    case "unica":
    case "derrumbe":
      return { w: joined((round as { letters: string[] }).letters) };
    case "gritos":
      // (its words change all the time)
      return {};
    default: {
      // A board to fill, or a word to guess
      const r = round as { board?: string[]; word?: string };
      return r.board?.length ? { w: r.board } : r.word ? { w: [r.word] } : {};
    }
  }
}

type Put = { by: number; what: string; why?: string };

const fromAttempt = (by: number, a: Attempt): Put => ({
  by,
  what: a.word,
  ...(a.ok ? {} : { why: a.reason === "notWord" && isWord(a.word) ? "misfit" : (a.reason ?? "wrong") }),
});

/** In `now` and not in `was` */
const added = <T>(was: readonly T[] | undefined, now: readonly T[] | undefined): T[] => (now ?? []).filter((v) => !was?.includes(v));
/** Players whose entry isn't the one before */
const changed = <T>(was: Record<number, T> | undefined, now: Record<number, T> | undefined): [number, T][] =>
  !now || was === now
    ? []
    : Object.entries(now).flatMap(([id, v]) => (v !== undefined && v !== was?.[Number(id)] ? [[Number(id), v] as [number, T]] : []));

/** What was put in between two states of the same round */
function putIn(game: FiestaGameId, round: unknown, was: PlayState, now: PlayState): Put[] {
  switch (game) {
    case "existe":
      return changed(was.answers, now.answers).map(([by, a]) => ({ by, what: a.value ? "yes" : "no" }));
    case "intrusa":
    case "correcta": {
      const { options } = round as IntrusaRound | CorrectaRound;
      return changed(was.answers, now.answers).map(([by, a]) => ({ by, what: options[a.value as number] }));
    }
    case "rellena":
      return changed(was.answers, now.answers).map(([by, a]) => ({ by, what: String(a.value) }));
    case "pesca": {
      const { fish } = round as PescaRound;
      return changed((was.x as PescaX).caught, (now.x as PescaX).caught).map(([i, by]) => ({
        by,
        what: fish[i].word,
        ...(fish[i].good ? {} : { why: "wrong" }),
      }));
    }
    case "enOrden": {
      // (the word is made by everyone; `by` sent it)
      const a = (now.x as EnOrdenX).sent;
      return a && a !== (was.x as EnOrdenX).sent ? [fromAttempt(a.by, a)] : [];
    }
    case "parejas": {
      const [a, b] = [was.x as ParejasX, now.x as ParejasX];
      const { pairs } = round as ParejasRound;
      return [
        ...changed(a.matched, b.matched).flatMap(([by, got]) => added(a.matched[by], got).map((i) => ({ by, what: pairs[i].join("/") }))),
        // (which two cards, only the phone knows)
        ...changed(a.misses, b.misses).map(([by]) => ({ by, what: "", why: "wrong" })),
      ];
    }
    case "falso": {
      const [a, b] = [was.x as FalsoX, now.x as FalsoX];
      const board = (round as FalsoRound).boards[b.t];
      if (!board || a.t !== b.t) return [];
      return [
        ...changed(a.finders[b.t], b.finders[b.t]).flatMap(([i, ids]) => added(a.finders[b.t]?.[i], ids).map((by) => ({ by, what: board.words[i] }))),
        ...changed(a.touched, b.touched).flatMap(([by, is]) => added(a.touched[by], is).map((i) => ({ by, what: board.words[i], why: "wrong" }))),
      ];
    }
    case "abecedario": {
      const [a, b] = [was.x as AbecedarioX, now.x as AbecedarioX];
      const { words, owners } = round as AbecedarioRound;
      return [
        ...(b.misses > a.misses && b.miss ? [{ by: b.miss.by, what: words[b.miss.i], why: "early" }] : []),
        ...added(a.laid, b.laid).map((i) => ({ by: owners[i], what: words[i] })),
      ];
    }
    default: {
      const written = changed((was.x as { last?: Record<number, Attempt> })?.last, (now.x as { last?: Record<number, Attempt> })?.last).map(
        ([by, a]) => fromAttempt(by, a),
      );
      if (game === "diez") {
        return [...written, ...changed((was.x as DiezX).votes, (now.x as DiezX).votes).map(([by, v]) => ({ by, what: String(v) }))];
      }
      if (game !== "farol") return written;
      const { options, votes } = now.x as FarolX;
      return [
        ...written,
        ...changed((was.x as FarolX).votes, votes).map(([by, i]) => ({ by, what: options[i].word, ...(options[i].real ? {} : { why: "wrong" }) })),
      ];
    }
  }
}

export interface DetailLog {
  /** The rounds of the game on that are over */
  rounds?: RoundDetail[];
  open?: OpenRound | null;
}

/** The party goes from one state to the next: what it leaves in the round's
 *  notes */
export function stepDetail(log: DetailLog, prev: FiestaRunState, next: FiestaRunState, now: number): DetailLog {
  if (next.trial || next.practice || prev.practice) return log.open ? { ...log, open: null } : log;
  if (next.phase === "play" && prev.phase !== "play") return { ...log, open: { at: next.deadline - next.phaseMs, a: {} } };
  const open = log.open;
  if (!open || prev.phase !== "play" || !prev.game) return log;
  if (next.phase === "play") {
    if (prev.play === next.play) return log;
    const puts = putIn(prev.game, prev.round, prev.play, next.play);
    if (!puts.length) return log;
    const ms = Math.max(0, now - open.at);
    const a = { ...open.a };
    for (const { by, what, why } of puts) {
      const mine = ONE_ANSWER.includes(prev.game) ? [] : (a[by] ?? []);
      if (mine.length >= MAX_TRIES) continue;
      const word = what.slice(0, MAX_LEN);
      a[by] = [...mine, why ? [word, ms, why] : [word, ms]];
    }
    return { ...log, open: { ...open, a } };
  }
  const result = next.result;
  // (ended halfway: it doesn't count, nor does the game)
  if (next.phase !== "result" || !result) return { ...log, open: null };
  const a = { ...open.a };
  if (ONE_ANSWER.includes(prev.game)) {
    for (const [id, [t]] of Object.entries(a)) if (result.players[Number(id)]?.ok === false) a[id] = [[t[0], t[1], "wrong"]];
  }
  const outcomes = Object.entries(result.players);
  const ok = result.team === "juntos" ? !!result.teamOk : outcomes.some(([, o]) => o.ok);
  const idle = outcomes.filter(([id, o]) => o.ok === null && !a[id]).map(([id]) => Number(id));
  const round: RoundDetail = {
    ...shownIn(prev.game, prev.round, prev.play),
    ok: ok ? 1 : 0,
    ms: Math.max(0, Math.round(now - open.at)),
    p: Object.fromEntries(outcomes.map(([id, o]) => [id, Math.round(o.points)])),
    ...(Object.keys(a).length ? { a } : {}),
    ...(idle.length ? { no: idle } : {}),
  };
  return { rounds: [...(log.rounds ?? []), round], open: null };
}

/** The server takes up to 32 KB a game */
const MAX_CHARS = 30_000;

/** A game that is over, to be sent (null: nothing noted) */
export function gameDetail(rounds: RoundDetail[] | undefined, team: string, level?: string): GameDetail | null {
  if (!rounds?.length) return null;
  const made = (most: number): GameDetail => ({
    t: team,
    ...(level ? { lv: level } : {}),
    r: rounds.map((r) => (r.a ? { ...r, a: Object.fromEntries(Object.entries(r.a).map(([id, tries]) => [id, tries.slice(0, most)])) } : r)),
  });
  for (const most of [MAX_TRIES, 15, 5]) {
    const d = made(most);
    if (JSON.stringify(d).length <= MAX_CHARS) return d;
  }
  return made(0);
}
