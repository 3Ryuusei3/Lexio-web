/**
 * The party's flow, as pure functions over the shared state: what comes
 * after each phase, and what each phone action does. The controller (host)
 * calls them with the clock and the dictionaries; tests call them directly.
 *
 * Each game: roulette → rules (first time) → command → rounds (play →
 * result) → its points (score) → the next game's roulette. The main screen
 * says when to go on after the roulette, the rules, each round and the
 * points (no countdowns there). A party can't be lost: it always ends on
 * the podium.
 *
 * By hand (`choose`), a grid with every game takes the roulette's place:
 * the main screen or the player with the remote marks one (no clock), and
 * «continue» goes to its rules.
 */
import type { FiestaRunState, FiestaStats, FiestaTally } from "../../store/useFiestaStore";
import { startTrack } from "./record";
import type { GameContext, PlayState } from "./games";
import { GAMES } from "./registry";
import { boardFound, startHints, stepHints } from "./hints";
import { canPlay } from "./catalog";
import { buildPlan, gamesFor, speedAt, startsFaster, teamFor, type PlayedCounts } from "./plan";
import { isComeback, modRules, roundMultiplier, scoreParts, teamBonus, teamLevel } from "./scoring";
import {
  ALL_GAMES,
  REACTIONS,
  type FiestaAction,
  type FiestaChoose,
  type FiestaControl,
  type FiestaCount,
  type FiestaGameId,
  type FiestaList,
  type FiestaMod,
  type FiestaPlayer,
  type PlayedGame,
} from "./types";
import { pick, type Rng } from "./words";
import { ROUND_INTRO_MS } from "../../constant";

export const ORDER_MS = 1800;
/** A round after the first: its banner ("RONDA 2 DE 5") */
export const ROUND_ORDER_MS = 1500;
export const ROULETTE_MS = 4500;
/** Remontada: the last one picks between two games (more time to choose) */
export const CHOOSE_MS = 10000;
/** Share of games (not the first nor the last) that get a twist */
export const MOD_CHANCE = 0.35;
/** Shortest wait between two reactions of the same player */
export const REACT_GAP_MS = 600;
/** Reactions kept (the TV only floats the new ones) */
const REACTIONS_KEPT = 8;
/** The last round's result, before the next game's roulette */
export const RESULT_MS = 4000;
/** The trial party: easy games, always these, always with the same boards
 *  (the host's dice are seeded with TRIAL_SEED) */
export const TRIAL_PLAN: FiestaGameId[] = ["existe", "tictac", "desorden"];
export const TRIAL_SEED = 2026;
/** A practice round of a long game lasts at most this (a short one, its
 *  normal time) */
export const PRACTICE_MS = 30000;
/** A round's answers can end it a bit before its time */
const EARLY_END_MS = 500;

export interface EngineCtx {
  now: number;
  rng: Rng;
  /** Dictionaries (players come from the state) */
  words: Omit<GameContext, "players" | "rng">;
}

type S = FiestaRunState;

/** ms into the round being played (0 while its letters drop in: what is
 *  answered meanwhile counts, at once) */
const playedMs = (s: S, now: number) => Math.max(0, now - (s.deadline - s.phaseMs));

const timed = (s: S, phase: S["phase"], ms: number, now: number, extra: Partial<S> = {}): S => ({
  ...s,
  ...extra,
  phase,
  phaseMs: ms,
  deadline: now + ms,
  hold: false,
});

/** A phase that waits for the main screen's «continue» (no countdown) */
const held = (s: S, phase: S["phase"], now: number, extra: Partial<S> = {}): S => ({
  ...s,
  ...extra,
  phase,
  phaseMs: 0,
  deadline: now,
  hold: true,
});

const gameCtx = (s: S, ctx: EngineCtx): GameContext => ({
  ...ctx.words,
  players: s.players,
  rng: ctx.rng,
});

const freshTally = (): FiestaTally => ({ roundsOk: 0, points: {}, hits: {}, misses: {}, fastMs: {}, base: 0, speed: 0 });

/** A new round of the game; null when no round could be built */
function withRound(s: S, game: FiestaGameId, ctx: EngineCtx): S | null {
  const round = GAMES[game].create(gameCtx(s, ctx));
  if (!round) return null;
  return { ...s, game, round, play: { answers: {} }, result: null };
}

export function startParty(
  s: S,
  opts: {
    list: FiestaList;
    count: FiestaCount;
    players: FiestaPlayer[];
    played?: PlayedCounts;
    /** custom: the games picked */
    picked?: FiestaGameId[];
    /** A trial party (TRIAL_PLAN, no twists) */
    trial?: boolean;
    /** Without a main screen: only the games that are whole on a phone */
    phones?: boolean;
  },
  ctx: EngineCtx,
): S {
  const trial = !!opts.trial;
  const picked = trial ? [] : (opts.picked ?? []);
  const plan = trial ? [...TRIAL_PLAN] : buildPlan(opts.count, opts.list, ctx.rng, opts.played, picked, opts.players.length, opts.phones);
  const scores: Record<number, number> = {};
  const stats: Record<number, FiestaStats> = {};
  const streaks: Record<number, number> = {};
  for (const p of opts.players) {
    scores[p.id] = 0;
    stats[p.id] = { right: 0, answered: 0, fastMs: null, bestStreak: 0, longest: null };
    streaks[p.id] = 0;
  }
  const base: S = {
    ...s,
    list: trial ? "mezcla" : opts.list,
    count: opts.count,
    picked,
    trial,
    phones: !!opts.phones,
    plan,
    players: opts.players,
    bench: [],
    seats: opts.players.map((p) => p.id),
    ended: null,
    // The one picked in the room, if they play; otherwise the first one in
    captain: opts.players.some((p) => p.id === s.captainPick) ? s.captainPick : (opts.players[0]?.id ?? null),
    scores,
    stats,
    streaks,
    seen: [],
    skipped: [],
    history: [],
    track: startTrack(ctx.now),
    tally: freshTally(),
    gamesPlayed: 0,
    mod: null,
    reactions: [],
    reactAt: {},
  };
  return goToGame(base, 0, ctx);
}

/** What every game starts from, before it's known which one */
const beforeGame = (s: S, index: number): Partial<S> => ({
  index,
  game: null,
  round: null,
  result: null,
  mod: null,
  speed: speedAt(s.plan.length, index),
  faster: startsFaster(s.plan.length, index),
});

/** By hand: the grid. With every game once, only the ones not played yet
 *  (a single one left is marked already) */
function goToGrid(s: S, index: number, ctx: EngineCtx): S {
  const options = gamesFor(s.list, undefined, s.picked, s.players.length, s.phones);
  const left = s.count === ALL_GAMES ? options.filter((g) => s.plan.indexOf(g) >= index) : options;
  const choices = left.length ? left : options;
  return held(s, "roulette", ctx.now, {
    ...beforeGame(s, index),
    roulette: { options, pick: s.plan[index], picker: s.captain, stopped: choices.length === 1, choices, hand: true },
  });
}

/** By hand: the grid is up and no game is marked yet */
export const waitingForPick = (s: Pick<S, "phase" | "roulette">) =>
  s.phase === "roulette" && !!s.roulette?.hand && !s.roulette.stopped;

/** The plan with `chosen` in this place (if it was coming later, the
 *  planned one goes there instead, so nothing is played twice) */
function planWith(s: S, chosen: FiestaGameId): FiestaGameId[] {
  const plan = [...s.plan];
  const later = plan.indexOf(chosen, s.index + 1);
  if (later >= 0) plan[later] = plan[s.index];
  plan[s.index] = chosen;
  return plan;
}

/** By hand: marks the next game (null: it can't be now) */
export function chooseGame(s: S, game: FiestaGameId): S | null {
  if (s.phase !== "roulette" || !s.roulette?.hand || !s.roulette.choices?.includes(game)) return null;
  if (s.roulette.stopped && s.roulette.pick === game) return null;
  return { ...s, plan: planWith(s, game), roulette: { ...s.roulette, pick: game, stopped: true } };
}

/** The planned game needs more people than are left (someone went): another
 *  one of its kind takes its place, one the party wasn't going to play if
 *  there is any */
function withEnough(s: S, index: number, rng: Rng): S {
  const planned = s.plan[index];
  if (canPlay(planned, s.players.length, s.phones)) return s;
  const all = gamesFor(s.list, undefined, s.picked, s.players.length, s.phones);
  const kind = all.filter((g) => GAMES[g].kind === GAMES[planned].kind);
  const pool = kind.length ? kind : all;
  const outside = pool.filter((g) => !s.plan.includes(g));
  const fresh = pool.filter((g) => g !== s.plan[index - 1]);
  const plan = [...s.plan];
  plan[index] = pick(outside.length ? outside : fresh.length ? fresh : pool, rng);
  return { ...s, plan };
}

/** The end: whoever the party went on without is there too, with the points
 *  they had */
const toPodium = (s: S, ctx: EngineCtx): S =>
  timed(s, "podium", 0, ctx.now, { players: [...s.players, ...(s.bench ?? [])], bench: [] });

/** Before each game: the roulette lands on it (or the grid, by hand) */
export function goToGame(given: S, index: number, ctx: EngineCtx): S {
  if (index >= given.plan.length) return toPodium(given, ctx);
  const s = withEnough(given, index, ctx.rng);
  if (!s.trial && s.choose === "hand") return goToGrid(s, index, ctx);
  return spin(s, index, ctx, true);
}

/** The roulette, about to land on the plan's game (`comeback`: whoever is
 *  last may pick it) */
function spin(s: S, index: number, ctx: EngineCtx, comeback = false): S {
  // Who stops it: the last one (points), or anyone (together)
  const ranked = [...s.players].sort((a, b) => (s.scores[a.id] ?? 0) - (s.scores[b.id] ?? 0));
  const picker =
    s.list === "juntos" ? (s.players.length ? pick(s.players, ctx.rng).id : null) : (ranked[0]?.id ?? null);
  const choices = comeback ? choicesFor(s, index, picker, ctx.rng) : undefined;
  return timed(s, "roulette", choices ? CHOOSE_MS : ROULETTE_MS, ctx.now, {
    ...beforeGame(s, index),
    roulette: { options: gamesFor(s.list, undefined, s.picked, s.players.length, s.phones), pick: s.plan[index], picker, stopped: false, ...(choices ? { choices } : {}) },
  });
}

/**
 * Remontada: from the second game on, whoever is last (each for themselves
 * or mixed, with points on the board) picks between the planned game and
 * another of its kind. Undefined: the reel decides as usual.
 */
function choicesFor(s: S, index: number, picker: number | null, rng: Rng): FiestaGameId[] | undefined {
  if (s.trial || s.list === "juntos" || index === 0 || picker === null) return undefined;
  const scores = s.players.map((p) => s.scores[p.id] ?? 0);
  const top = Math.max(0, ...scores);
  // Nobody ahead of them: nothing to make up
  if (top <= 0 || (s.scores[picker] ?? 0) >= top) return undefined;
  const planned = s.plan[index];
  const others = gamesFor(s.list, GAMES[planned].kind, s.picked, s.players.length, s.phones).filter(
    (g) => g !== planned && g !== s.plan[index - 1] && !s.skipped?.includes(g),
  );
  if (!others.length) return undefined;
  return [planned, pick(others, rng)];
}

/** The game's twist, now and then (not on the first game nor the last,
 *  which already counts double; never the same one twice in a row) */
export function pickMod(s: S, game: FiestaGameId, rng: Rng): FiestaMod | null {
  if (s.trial || s.index === 0 || s.index >= s.plan.length - 1) return null;
  if (rng() >= MOD_CHANCE) return null;
  const def = GAMES[game];
  const opts: FiestaMod[] = ["doble"];
  // Less time: only the short ones (the long ones have their own timeline)
  if (def.kind === "short") opts.push("expres");
  // Per player: only where each one scores for themselves
  if (teamFor(game, s.list) === "todos") {
    opts.push("fuego");
    if (def.speedBonus) opts.push("rayo");
    if (s.list !== "juntos" && s.players.length > 1) opts.push("remontada");
  }
  const prev = s.history[s.history.length - 1]?.mod;
  const fresh = opts.filter((m) => m !== prev);
  return pick(fresh.length ? fresh : opts, rng);
}

/** After the roulette: the game's rules (every time: a reminder never
 *  hurts, and whoever joined later sees them too), then its command */
function startGame(s: S, ctx: EngineCtx): S {
  const game = s.roulette!.pick;
  const next = withRound(s, game, ctx);
  // No round for this game (tiny dictionary): the next one
  if (!next) return goToGame(s, s.index + 1, ctx);
  const base: Partial<S> = {
    team: teamFor(game, s.list),
    roundNo: 1,
    rounds: GAMES[game].rounds,
    ready: [],
    tally: freshTally(),
    mod: pickMod(s, game, ctx.rng),
  };
  return held(next, "explain", ctx.now, {
    ...base,
    seen: s.seen.includes(game) ? s.seen : [...s.seen, game],
  });
}

function startPlay(s: S, ctx: EngineCtx): S {
  const def = GAMES[s.game!];
  const init = def.initState?.(s.round, s.players, ctx.rng) ?? { answers: {} };
  // Board games: the gift letter from the start (see ./hints)
  const hints = startHints(s.game!, s.round);
  const play = hints ? { ...init, hints } : init;
  const ms = Math.round(def.playMs(s.round, s.speed) * modRules(s.mod).time);
  // The clock starts once the letters have dropped in, as in every mode
  // (phaseMs, how long it is played, doesn't count them)
  return timed(s, "play", s.practice ? Math.min(ms, def.practiceMs ?? PRACTICE_MS) : ms, ctx.now + ROUND_INTRO_MS, { play });
}

/**
 * From the rules: a practice round of the game (a fresh board, scores
 * nothing); its result goes back to the rules (null: not now)
 */
export function practice(s: S, ctx: EngineCtx): S | null {
  if (s.phase !== "explain" || !s.hold || !s.game) return null;
  const next = withRound(s, s.game, ctx);
  if (!next) return null;
  return startPlay({ ...next, practice: true }, ctx);
}

/**
 * What can take the place of the game whose rules are up: first a game this
 * party wasn't going to play (of the same kind if there is one), then one
 * that was coming later (they swap places), then, if the party repeats
 * games, any other
 */
function replacements(s: S): FiestaGameId[] {
  const no = new Set<FiestaGameId>([...(s.skipped ?? []), ...(s.game ? [s.game] : [])]);
  const all = gamesFor(s.list, undefined, s.picked, s.players.length, s.phones).filter((g) => g !== s.game);
  const outside = all.filter((g) => !s.plan.includes(g) && !no.has(g));
  const sameKind = outside.filter((g) => GAMES[g].kind === GAMES[s.game!].kind);
  if (sameKind.length) return sameKind;
  if (outside.length) return outside;
  const later = all.filter((g) => s.plan.includes(g, s.index + 1));
  const liked = later.filter((g) => !no.has(g));
  if (liked.length) return liked;
  if (later.length || s.count === ALL_GAMES) return later;
  // (not the one just played, if there's another)
  const fresh = all.filter((g) => g !== s.plan[s.index - 1]);
  return fresh.length ? fresh : all;
}

/** From the rules: there is another game to play instead (a trial party is
 *  always the same) */
export function canChangeGame(s: S): boolean {
  if (s.phase !== "explain" || !s.hold || !s.game || s.trial) return false;
  // By hand, back to the grid (all of them once: another one has to be left)
  if (s.choose === "hand") return s.count !== ALL_GAMES || s.index < s.plan.length - 1;
  return replacements(s).length > 0;
}

/**
 * From the rules: this game isn't played, another one takes its place. The
 * roulette spins again for it (by hand: back to the grid). Null: not now
 */
export function changeGame(s: S, ctx: EngineCtx): S | null {
  if (!canChangeGame(s)) return null;
  const skipped = [...new Set([...(s.skipped ?? []), s.game!])];
  if (s.choose === "hand") return goToGrid({ ...s, skipped }, s.index, ctx);
  const plan = planWith(s, pick(replacements(s), ctx.rng));
  // (the roulette stops by itself or whoever has it stops it: no choosing
  // between two again)
  return spin({ ...s, skipped, plan }, s.index, ctx);
}

/** A new play state: the clock loses what it cut, and everything in can end
 *  the round early */
function withPlay(s: S, given: PlayState, ctx: EngineCtx): S {
  const def = GAMES[s.game!];
  // (the hints go on from the last ones: a game's state never drops them;
  // a word found may give one)
  let play = given;
  const kept = play.hints ?? s.play.hints;
  if (kept) {
    const ms = playedMs(s, ctx.now);
    play = { ...play, hints: stepHints(s.round, kept, boardFound(play.x), ms) ?? kept };
  }
  const cut = (play.cutMs ?? 0) - (s.play.cutMs ?? 0);
  const next = { ...s, play, deadline: s.deadline - Math.max(0, cut) };
  if (def.done(s.round, play, s.players)) next.deadline = Math.min(next.deadline, ctx.now + EARLY_END_MS);
  return next;
}

/** Games with their own timers (the potato…): what changed this tick */
function playTick(s: S, ctx: EngineCtx): S | null {
  const def = GAMES[s.game!];
  const ms = playedMs(s, ctx.now);
  const play = def.onTick?.(s.round, s.play, ms, s.players, ctx.rng) ?? null;
  if (play) return withPlay(s, play, ctx);
  // Board games: a while without a word gives a letter
  const hints = s.play.hints && stepHints(s.round, s.play.hints, boardFound(s.play.x), ms);
  return hints ? { ...s, play: { ...s.play, hints } } : null;
}

/** A result label that is a word (not a number nor an i18n key) */
const WORD_LABEL = /^[A-ZÁÉÍÓÚÜÑ]{3,}$/;

/** The round is over: what each one did, scored BABEL style */
function endPlay(s: S, ctx: EngineCtx): S {
  const def = GAMES[s.game!];
  const result = def.resolve(s.round, s.play, s.players, s.team);
  // Practice: what each one did, but nothing counts (and the main screen
  // says when to go back to the rules)
  if (s.practice) return held(s, "result", ctx.now, { result });
  const scores = { ...s.scores };
  const stats = { ...s.stats };
  const streaks = { ...s.streaks };
  const t = s.tally;
  const tally: FiestaTally = {
    ...t,
    points: { ...t.points },
    hits: { ...t.hits },
    misses: { ...t.misses },
    fastMs: { ...t.fastMs },
  };
  const lastGame = s.index >= s.plan.length - 1;
  const finalRound = s.rounds > 1 && s.roundNo >= s.rounds;
  const rules = modRules(s.mod);
  const roundMult = roundMultiplier(finalRound, lastGame) * rules.points;
  const leader = Math.max(0, ...s.players.map((p) => s.scores[p.id] ?? 0));
  for (const p of s.players) {
    const o = result.players[p.id];
    if (!o) continue;
    const ms = s.play.answers[p.id]?.ms;
    streaks[p.id] = o.ok ? (streaks[p.id] ?? 0) + 1 : 0;
    const speed = o.speed ?? (def.speedBonus && o.ok && ms !== undefined ? 1 - ms / s.phaseMs : 0);
    const parts = scoreParts({
      base: o.points,
      speed,
      streak: streaks[p.id],
      round: roundMult,
      comeback: isComeback(s.scores[p.id] ?? 0, leader, rules),
      rules,
    });
    result.players[p.id] = { ...o, points: parts.total, parts };
    scores[p.id] = (scores[p.id] ?? 0) + parts.total;
    tally.points[p.id] = (tally.points[p.id] ?? 0) + parts.total;
    tally.base += parts.base;
    tally.speed += parts.speed;
    // Who helped, who was quick, who missed (shown after the game)
    tally.hits[p.id] = (tally.hits[p.id] ?? 0) + (o.hits ?? (o.ok ? 1 : 0));
    tally.misses[p.id] = (tally.misses[p.id] ?? 0) + (o.misses ?? (o.ok === false ? 1 : 0));
    const first = o.ms ?? (o.ok ? ms : undefined);
    if (first !== undefined && (tally.fastMs[p.id] === undefined || first < tally.fastMs[p.id])) tally.fastMs[p.id] = first;
    const st = stats[p.id] ?? { right: 0, answered: 0, fastMs: null };
    // The night's awards: best streak, longest word right
    const word = o.ok && o.label && WORD_LABEL.test(o.label) ? o.label : null;
    stats[p.id] = {
      answered: st.answered + (o.ok === null ? 0 : 1),
      right: st.right + (o.ok ? 1 : 0),
      fastMs: first !== undefined && (st.fastMs === null || first < st.fastMs) ? first : st.fastMs,
      bestStreak: Math.max(st.bestStreak ?? 0, streaks[p.id]),
      longest: word && word.length > (st.longest?.length ?? 0) ? word : (st.longest ?? null),
    };
  }
  const someoneRight = Object.values(result.players).some((o) => o.ok);
  tally.roundsOk += (result.team === "juntos" ? result.teamOk : someoneRight) ? 1 : 0;
  const extra = { result, scores, stats, streaks, tally };
  // More rounds: the main screen moves on when everyone has seen it
  return s.roundNo < s.rounds ? held(s, "result", ctx.now, extra) : timed(s, "result", RESULT_MS, ctx.now, extra);
}

/** The game is over: its team bonus (together) and its entry for the
 *  summary; then its points screen */
function finishGame(s: S, ctx: EngineCtx): S {
  const t = s.tally;
  const lastGame = s.index >= s.plan.length - 1;
  const juntos = s.team === "juntos";
  const level = juntos ? teamLevel(s.rounds, t.roundsOk, !!s.result?.teamOk, s.result?.progress) : undefined;
  const bonus = level ? teamBonus(level, lastGame) * modRules(s.mod).points : 0;
  const points = { ...t.points };
  const scores = { ...s.scores };
  for (const p of s.players) {
    points[p.id] = (points[p.id] ?? 0) + bonus;
    scores[p.id] = (scores[p.id] ?? 0) + bonus;
  }
  const best = Object.entries(points)
    .map(([id, n]) => ({ id: Number(id), points: n }))
    .sort((a, b) => b.points - a.points)[0];
  const total = Object.values(t.points).reduce((a, b) => a + b, 0);
  const played: PlayedGame = {
    game: s.game!,
    team: s.team,
    rounds: s.roundNo,
    roundsOk: t.roundsOk,
    level,
    bonus,
    points,
    hits: t.hits,
    misses: t.misses,
    fastMs: t.fastMs,
    parts: { base: t.base, speed: t.speed, extra: Math.max(0, total - t.base - t.speed) },
    best: best && best.points > 0 ? best : null,
    mod: s.mod,
  };
  return held(s, "score", ctx.now, {
    scores,
    history: [...s.history, played],
    gamesPlayed: s.gamesPlayed + 1,
  });
}

/** From a game's points: the same one again, with another board (one game
 *  more: none of the others is lost). Straight to its rules, so everyone is
 *  ready and the keyboards come up */
export function replay(s: S, ctx: EngineCtx): S | null {
  if (!canReplay(s)) return null;
  const game = s.game!;
  const index = s.index + 1;
  const plan = [...s.plan.slice(0, index), game, ...s.plan.slice(index)];
  const next: S = { ...s, plan };
  return startGame(
    { ...next, ...beforeGame(next, index), roulette: { options: [game], pick: game, picker: null, stopped: true, hand: s.choose === "hand" } },
    ctx,
  );
}
export const canReplay = (s: Pick<S, "phase" | "hold" | "trial" | "game" | "players" | "phones">) =>
  s.phase === "score" && s.hold && !s.trial && !!s.game && canPlay(s.game, s.players.length, s.phones);

/** The roulette or by hand, from now on (on the roulette's screen, at once) */
export function setChoose(s: S, choose: FiestaChoose, ctx: EngineCtx): S | null {
  if (s.trial || s.choose === choose || s.phase === "idle" || s.phase === "podium") return null;
  const next = { ...s, choose };
  if (s.phase !== "roulette") return next;
  return choose === "hand" ? goToGrid(next, s.index, ctx) : spin(next, s.index, ctx, true);
}

/** These ones don't play any more: what they had in the game (their letters,
 *  their turn to write) goes to the others, and if nobody else was missing,
 *  the round ends. The remote, if they had it, to the first one left */
export function withoutPlayers(s: S, ids: number[], ctx: EngineCtx): S {
  const players = s.players.filter((p) => !ids.includes(p.id));
  const next: S = {
    ...withCaptain(s, s.captain !== null && !ids.includes(s.captain) ? s.captain : (players[0]?.id ?? null)),
    players,
  };
  if (s.round && s.game && players.length) next.round = GAMES[s.game].leave?.(s.round, ids, players) ?? s.round;
  return next.phase === "play" && players.length ? withPlay(next, next.play, ctx) : next;
}

/** Go on without someone (their points stay: see `back`) */
export function bench(s: S, id: number, ctx: EngineCtx): S | null {
  const player = s.players.find((p) => p.id === id);
  if (!player || s.players.length < 2 || s.phase === "idle" || s.phase === "podium") return null;
  return { ...withoutPlayers(s, [id], ctx), bench: [...(s.bench ?? []), player] };
}

/** They're connected again: they play from now on */
export function back(s: S, ids: number[]): S | null {
  const again = (s.bench ?? []).filter((p) => ids.includes(p.id));
  if (!again.length || s.phase === "idle" || s.phase === "podium") return null;
  return { ...s, players: [...s.players, ...again], bench: s.bench.filter((p) => !ids.includes(p.id)) };
}

/**
 * The party ends here: the podium, with the games finished. The one halfway
 * doesn't count (its points go), unless its last round was already over
 */
export function endParty(s: S, save: boolean, ctx: EngineCtx): S | null {
  if (s.phase === "idle" || s.phase === "podium") return null;
  let last = s;
  if (s.phase === "result" && !s.practice && s.roundNo >= s.rounds) last = finishGame(s, ctx);
  else if (s.phase === "order" || s.phase === "play" || s.phase === "result") {
    const scores = { ...s.scores };
    for (const [id, n] of Object.entries(s.tally.points)) scores[Number(id)] = (scores[Number(id)] ?? 0) - n;
    last = { ...s, scores };
  }
  return toPodium(
    {
      ...last,
      practice: false,
      result: null,
      // (as long as it was in the end)
      plan: last.history.map((h) => h.game),
      ended: save && last.history.length > 0 ? "saved" : "unsaved",
    },
    ctx,
  );
}

/** The party's options (null: not now) */
export function control(s: S, action: FiestaControl, ctx: EngineCtx): S | null {
  switch (action.type) {
    case "setChoose":
      return setChoose(s, action.choose, ctx);
    case "bench":
      return bench(s, action.id, ctx);
    case "replay":
      return replay(s, ctx);
    case "endParty":
      return endParty(s, action.save, ctx);
  }
}

/** Cut a practice round (while it is played): back to the rules (null:
 *  no practice on) */
export function stopPractice(s: S, ctx: EngineCtx): S | null {
  if (!s.practice || (s.phase !== "play" && s.phase !== "result")) return null;
  return backToRules(s, ctx);
}

/** The remote changes hands (and with it, who picks on the grid) */
export const withCaptain = (s: S, captain: number | null): S => ({
  ...s,
  captain,
  roulette: s.roulette?.hand ? { ...s.roulette, picker: captain } : s.roulette,
});

/** The main screen gives the remote to someone else */
export function giveCaptain(s: S, to: number): S | null {
  if (to === s.captain || !s.players.some((p) => p.id === to)) return null;
  return withCaptain(s, to);
}

/** After a practice round: the rules again, with a fresh board for the
 *  real game */
function backToRules(s: S, ctx: EngineCtx): S {
  const next = withRound({ ...s, practice: false }, s.game!, ctx) ?? { ...s, practice: false, result: null, play: { answers: {} } };
  return held(next, "explain", ctx.now);
}

/** The next round of the game: its banner, then play */
function nextRound(s: S, ctx: EngineCtx): S {
  const next = withRound(s, s.game!, ctx);
  if (!next) return finishGame(s, ctx);
  return timed(next, "order", ROUND_ORDER_MS, ctx.now, { roundNo: s.roundNo + 1 });
}

/**
 * The main screen's «continue»: after the roulette, after the rules and
 * between rounds (null: nothing waits for it now)
 */
export function advance(s: S, ctx: EngineCtx): S | null {
  if (!s.hold) return null;
  switch (s.phase) {
    case "roulette":
      return waitingForPick(s) ? null : startGame(s, ctx);
    case "explain":
      return timed(s, "order", ORDER_MS, ctx.now);
    case "result":
      return s.practice ? backToRules(s, ctx) : nextRound(s, ctx);
    case "score":
      return goToGame(s, s.index + 1, ctx);
    default:
      return null;
  }
}

/** The clock: moves on when the current phase's time is up (null: nothing) */
export function tick(s: S, ctx: EngineCtx): S | null {
  if (s.phase === "idle" || s.phase === "podium" || s.hold) return null;
  if (ctx.now < s.deadline) return s.phase === "play" ? playTick(s, ctx) : null;
  switch (s.phase) {
    case "roulette":
      // It stops by itself; then the main screen says when to start
      return held(s, "roulette", ctx.now, { roulette: { ...s.roulette!, stopped: true } });
    case "order":
      return startPlay(s, ctx);
    case "play":
      return endPlay(s, ctx);
    case "result":
      return finishGame(s, ctx);
    default:
      return null;
  }
}

/** Each word sent is told apart from the last one, even the same word again
 *  (the phone shakes its input for every miss) */
function stampLast(before: PlayState, play: PlayState, from: number, at: number): PlayState {
  type Last = { last?: Record<number, object> };
  const last = (play.x as Last | undefined)?.last;
  const mine = last?.[from];
  if (!mine || mine === (before.x as Last | undefined)?.last?.[from]) return play;
  return { ...play, x: { ...(play.x as object), last: { ...last, [from]: { ...mine, at } } } };
}

/** A phone's action (null: ignored) */
export function act(s: S, from: number, action: FiestaAction, ctx: EngineCtx): S | null {
  if (!s.players.some((p) => p.id === from)) return null;
  switch (action.type) {
    case "answer": {
      if (s.phase !== "play" || ctx.now >= s.deadline) return null;
      const def = GAMES[s.game!];
      const ms = playedMs(s, ctx.now);
      const play = def.act(s.round, s.play, from, action.value, ms);
      return play ? withPlay(s, stampLast(s.play, play, from, ctx.now), ctx) : null;
    }
    case "ready": {
      // (shown on the main screen; the host starts the game)
      if (s.phase !== "explain" || s.ready.includes(from)) return null;
      return { ...s, ready: [...s.ready, from] };
    }
    case "stopRoulette": {
      if (s.roulette?.hand) return from === s.captain && action.game ? chooseGame(s, action.game) : null;
      if (s.phase !== "roulette" || s.roulette?.stopped || s.roulette?.picker !== from) return null;
      const chosen = action.game;
      if (!chosen || !s.roulette.choices?.includes(chosen)) {
        return held(s, "roulette", ctx.now, { roulette: { ...s.roulette, stopped: true } });
      }
      // Remontada: their game takes this place
      return held(s, "roulette", ctx.now, { plan: planWith(s, chosen), roulette: { ...s.roulette, pick: chosen, stopped: true } });
    }
    case "react": {
      const e = action.emoji;
      if (!Number.isInteger(e) || e < 0 || e >= REACTIONS.length) return null;
      if (ctx.now - (s.reactAt?.[from] ?? 0) < REACT_GAP_MS) return null;
      const reactions = s.reactions ?? [];
      const n = (reactions[reactions.length - 1]?.n ?? 0) + 1;
      return {
        ...s,
        reactions: [...reactions.slice(-(REACTIONS_KEPT - 1)), { n, from, e }],
        reactAt: { ...s.reactAt, [from]: ctx.now },
      };
    }
    case "advance": {
      // Only the player with the remote (the main screen has its own button)
      if (from !== s.captain) return null;
      return advance(s, ctx);
    }
    case "practice": {
      if (from !== s.captain) return null;
      return practice(s, ctx);
    }
    case "stopPractice": {
      if (from !== s.captain) return null;
      return stopPractice(s, ctx);
    }
    case "changeGame": {
      if (from !== s.captain) return null;
      return changeGame(s, ctx);
    }
    case "passCaptain": {
      if (from !== s.captain || action.to === from || !s.players.some((p) => p.id === action.to)) return null;
      return withCaptain(s, action.to);
    }
    case "setChoose":
    case "bench":
    case "replay":
    case "endParty":
      return from === s.captain ? control(s, action, ctx) : null;
  }
  return null;
}

/** Someone joined the room mid-party: they play from now on */
export function addPlayers(s: S, players: FiestaPlayer[]): S | null {
  // (the ones the party goes on without come back by themselves: `back`)
  const known = new Set([...s.players, ...(s.bench ?? [])].map((p) => p.id));
  const fresh = players.filter((p) => !known.has(p.id));
  if (!fresh.length) return null;
  const scores = { ...s.scores };
  const stats = { ...s.stats };
  const streaks = { ...s.streaks };
  for (const p of fresh) {
    scores[p.id] ??= 0;
    stats[p.id] ??= { right: 0, answered: 0, fastMs: null, bestStreak: 0, longest: null };
    streaks[p.id] ??= 0;
  }
  // Nobody had the remote: the first newcomer gets it
  return {
    ...withCaptain(s, s.captain ?? fresh[0].id),
    players: [...s.players, ...fresh],
    seats: [...(s.seats ?? []), ...fresh.map((p) => p.id).filter((id) => !s.seats?.includes(id))],
    scores,
    stats,
    streaks,
  };
}
