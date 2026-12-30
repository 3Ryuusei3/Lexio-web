/**
 * Records the solo games in the history (services/gameHistory): it watches
 * the game store, so the screens don't have to call anything.
 *
 *   start      the game's row as soon as a game starts (screen loading/game)
 *   each round its words (board word, words found in the order they were
 *              found with their times, words to find, words typed that
 *              aren't there, repeats, how long it took) and the totals,
 *              when the round ends
 *   between    the game is also autosaved (saved_games) wherever it could be
 *   rounds     saved by hand: if the browser closes, ¿CONTINUAR? brings it back
 *   page hides the round being played and how the game goes, with the screen
 *              it was on (keepalive, so it gets there): if it's never opened
 *              again, that's where it was left
 *   end        finished (end screen) or abandoned (back to the home); the
 *              score's trigger links the game to its ranking row
 *
 * Offline: whatever didn't get there waits on the device (history/outbox),
 * also after the game ends or the page closes, with its start date and its
 * autosave to drop; it goes before the queued scores (scoreUpload).
 *
 * GUARDAR Y SALIR leaves the game open (detachGameRecorder) and the saved
 * game carries its run id, so going on with it goes on with the same row.
 * Rooms aren't recorded here: the server archives them.
 */
import useGameStore from "../store/useGameStore";
import useBabelStore from "../store/useBabelStore";
import { getPlayLanguage } from "../i18n/playLanguage";
import { soloPlayName } from "../utils/soloName";
import type Word from "../types/Word";
import type { WordScores } from "../types/WordScore";
import { getDeviceId } from "../utils/deviceId";
import { LOCAL_APP } from "../utils/localApp";
import {
  autosaveGameRow,
  updateGameRow,
  updateGameRowOnExit,
  type GameEnd,
  type GameInfo,
  type GameTotals,
  type HistoryRound,
} from "../services/gameHistory";
import { flushHistoryOutbox, keepRun, outboxRun, removeRun, sendRun, type OutboxRun } from "./outbox";

type State = ReturnType<typeof useGameStore.getState>;

const TRACKED = ["infinite", "daily", "arcade", "babel", "sprint"];
const PAUSABLE = ["infinite", "arcade", "babel"];
/** BABEL's screens between floors (where it can be saved) */
const BETWEEN = ["lobby", "floor", "choice", "next", "shop", "event"];

interface Run extends OutboxRun {
  /** Calls to the server, one after the other */
  chain: Promise<void>;
}

let run: Run | null = null;
let liveWords: Word[] = [];

// ── The game as a whole: page hidden, screens between rounds ────────────
interface Track {
  hiddenMs: number;
  hiddenSince: number | null;
  screens: Record<string, [number, number]>;
  screen: string;
  screenSince: number;
}
let track: Track | null = null;

const newTrack = (screen: string): Track => ({
  hiddenMs: 0,
  hiddenSince: typeof document !== "undefined" && document.visibilityState === "hidden" ? Date.now() : null,
  screens: {},
  screen,
  screenSince: Date.now(),
});

/** Its screens, with the one it's on (rounds aren't screens) */
const screensOf = (t: Track): Track["screens"] => {
  if (t.screen === "game") return { ...t.screens };
  const was = t.screens[t.screen] ?? [0, 0];
  return { ...t.screens, [t.screen]: [was[0] + 1, was[1] + (Date.now() - t.screenSince)] };
};

/** The screen changes: the time on the one before */
function onScreen(next: string) {
  const t = track;
  if (!t || t.screen === next) return;
  t.screens = screensOf(t);
  t.screen = next;
  t.screenSince = Date.now();
}

/** BABEL's run as it is (its log of choices, its cards, its floors) */
const babelInfo = (): Record<string, unknown> => {
  const b = useBabelStore.getState();
  return {
    floor: b.floor,
    coins: b.coins,
    lives: b.lives,
    boss: b.bossId,
    errors: b.errors,
    cards: b.cards.map((c) => (c.upgraded ? `${c.id}+` : c.id)),
    log: b.log,
    floors: b.results,
  };
};

/** How the game went, as it leaves: `screen`, where it was left */
function gameInfo(r: Run, screen: string, abandoned: boolean): GameInfo {
  const s = useGameStore.getState();
  const t = track;
  // (the screen it leaves from counts too)
  const screens = t ? screensOf(t) : {};
  const hidden = t ? Math.round(t.hiddenMs + (t.hiddenSince != null ? Date.now() - t.hiddenSince : 0)) : 0;
  const inRound = abandoned && screen === "game" && !!roundLog && roundLog.word === s.randomWord;
  const babel = r.mode === "babel";
  return {
    ...(hidden ? { hiddenMs: hidden } : {}),
    ...(Object.keys(screens).length ? { screens } : {}),
    exit: {
      screen,
      level: babel ? useBabelStore.getState().floor : s.level,
      ...(babel ? { phase: useBabelStore.getState().phase } : {}),
      ...(inRound && roundLog ? { roundMs: ms(roundLog, Date.now()), round: toRound(s.randomWord, liveWords) } : {}),
    },
    ...(babel ? { babel: babelInfo() } : {}),
  };
}

const newRunId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

const tracked = (s: State) =>
  s.players === "single" && !s.roomCode && TRACKED.includes(s.gameMode);

const totalsOf = (s: State, startedAt: number): GameTotals => ({
  score: Math.max(0, Math.round(s.totalPoints)),
  level: s.level,
  rounds: s.numberOfRounds,
  perfects: s.numberOfPerfectRounds,
  durationMs: Date.now() - startedAt,
});

// ── The round in play: when each word was found, what else was typed ────
const MAX_MISSES = 30;
const MAX_MISS_LENGTH = 15;

interface RoundLog {
  /** The round's screen and board word: a new one starts a new log */
  key: string;
  word: string;
  /** The clock's start (the first one seen: later shifts don't move it) */
  startedAt: number;
  durationMs: number;
  /** First time each board word was typed while not found */
  hits: Map<string, number>;
  misses: string[];
  repeats: number;
  /** The challenges in play (board mechanics, era rules, boss…) */
  tags: string[];
  /** SPRINT: words the level asks for */
  goal?: number;
  /** When the board's letters showed */
  revealAt?: number;
  /** Words with a letter showing: since when, and most letters seen */
  hints: Map<string, [number, number]>;
  /** MODO LEXIO: each step it went through [start, end, step] (real ms) */
  lexio: { since: number; until: number; tier: number }[];
  lexioSeen: boolean;
  lexioFill: number;
  lexioTiers: Record<string, number>;
  lexioExtra: number;
  goldExtra: number;
  points: number | null;
  /** What each word found gave (and the golden ones) */
  scores: WordScores;
  /** Time with the page hidden during the round */
  hiddenMs: number;
  hiddenSince: number | null;
}

let roundLog: RoundLog | null = null;
/** The last round's log key, closed: late updates of its screen don't open it again */
let closedKey: string | null = null;

const hiddenOf = (log: RoundLog) =>
  Math.round(log.hiddenMs + (log.hiddenSince != null ? Date.now() - log.hiddenSince : 0));
const ms = (log: RoundLog, at: number) => Math.max(0, Math.round(at - log.startedAt));

const toRound = (word: string, words: Word[]): HistoryRound => {
  const found = words.filter((x) => x.guessed).map((x) => x.word);
  const log = roundLog && roundLog.word === word ? roundLog : null;
  if (!log) return { w: word, f: found, n: words.length };
  const at = (w: string) => log.hits.get(w) ?? Infinity;
  // (stable: words with no time keep the board's order, at the end)
  const ordered = [...found].sort((a, b) => at(a) - at(b));
  const hints = [...log.hints.entries()];
  const lexioWords = Object.entries(log.lexioTiers).filter(([w]) => found.includes(w));
  return {
    w: word,
    f: ordered,
    n: words.length,
    t: ordered.map((w) => (log.hits.has(w) ? ms(log, at(w)) : null)),
    ...(log.goal ? { g: log.goal } : {}),
    ...(log.misses.length ? { x: [...log.misses] } : {}),
    ...(log.repeats ? { r: log.repeats } : {}),
    e: ms(log, Date.now()),
    d: Math.round(log.durationMs),
    ...(log.points != null ? { p: Math.round(log.points) } : {}),
    // (every word's points, in the order of `f`)
    ...(ordered.length && ordered.every((w) => log.scores[w]) ? { q: ordered.map((w) => log.scores[w].p) } : {}),
    ...(ordered.some((w) => log.scores[w]?.g) ? { y: ordered.filter((w) => log.scores[w]?.g) } : {}),
    ...(hiddenOf(log) ? { o: hiddenOf(log) } : {}),
    ...(log.tags.length ? { m: [...log.tags] } : {}),
    ...(log.revealAt != null ? { v: ms(log, log.revealAt) } : {}),
    ...(hints.length ? { h: Object.fromEntries(hints.map(([w, [t, n]]) => [w, [ms(log, t), n]])) } : {}),
    ...(log.lexioSeen
      ? {
          l: {
            s: log.lexio.map((x) => [ms(log, x.since), ms(log, x.until), x.tier]),
            fill: Math.round(log.lexioFill * 100) / 100,
            ...(lexioWords.length ? { w: Object.fromEntries(lexioWords) } : {}),
            ...(log.lexioExtra ? { pts: Math.round(log.lexioExtra) } : {}),
            ...(log.goldExtra ? { gold: Math.round(log.goldExtra) } : {}),
          },
        }
      : {}),
  };
};

/** The run as the device keeps it (no promise chain) */
const plain = (r: Run): OutboxRun => {
  const copy: Partial<Run> = { ...r };
  delete copy.chain;
  return copy as OutboxRun;
};

/** Sends what is pending; what can't get there stays on the device */
function flush(r: Run) {
  r.chain = r.chain.then(async () => {
    const box = plain(r);
    const sentEnd = box.end;
    const sentDrop = box.dropSave;
    const sentInfo = box.info;
    const result = await sendRun(box);
    // (sendRun moved the run on: what was sent, the game's id). The end is
    // only cleared if it's the one this call carried: the game may have
    // ended while it was on its way
    r.gameId = box.gameId;
    r.pending = box.pending;
    if (r.end === sentEnd) r.end = box.end;
    if (r.dropSave === sentDrop) r.dropSave = box.dropSave;
    if (r.info === sentInfo) r.info = box.info;
    if (result === "busy") return;
    if (result === "drop") removeRun(r.runId);
    else keepRun(plain(r));
  });
  return r.chain;
}

let flushTimer: ReturnType<typeof setTimeout> | null = null;
const flushSoon = () => {
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = setTimeout(() => {
    flushTimer = null;
    if (run) void flush(run);
  }, 400);
};

/** The game as a saved game would keep it, with its run (utils/savedGame) */
let snapshot: (() => object | null) | null = null;
export function setSnapshotSource(fn: () => object | null) {
  snapshot = fn;
}

let autosaveTimer: ReturnType<typeof setTimeout> | null = null;
function autosaveSoon() {
  if (autosaveTimer) clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => {
    autosaveTimer = null;
    const r = run;
    if (!r || !PAUSABLE.includes(r.mode)) return;
    // After the game's row (its id goes in the saved game). Offline it just
    // doesn't get there: the next screen between rounds tries again
    void r.chain.then(() => {
      if (run !== r) return;
      const data = snapshot?.();
      if (!data) return;
      // (auto: a game still being played on this device; other devices of
      // the account leave it alone for a while, see refreshSavedGames)
      autosaveGameRow(r.mode, { ...data, ...savedRunFields(), auto: true, deviceId: getDeviceId() }, r.runId).catch(
        () => undefined,
      );
    });
  }, 1000);
}

function begin(s: State) {
  const startedAt = Date.now();
  run = {
    runId: newRunId(),
    mode: s.gameMode,
    difficulty: s.gameDifficulty,
    language: getPlayLanguage(),
    name: soloPlayName(),
    challengeNumber: s.gameMode === "daily" ? s.currentChallengeNumber : null,
    startedAt,
    gameId: null,
    pending: [],
    totals: totalsOf(s, startedAt),
    chain: Promise.resolve(),
  };
  track = newTrack(s.mode);
  // (on the device first: a page closed before the row is made still counts)
  keepRun(plain(run));
  void flush(run);
}

function end(state: GameEnd, screen: string) {
  const r = run;
  if (!r) return;
  // (now: leaving clears the round in play and BABEL's run)
  const info = gameInfo(r, screen, state === "abandoned");
  run = null;
  track = null;
  liveWords = [];
  roundLog = null;
  closedKey = null;
  if (autosaveTimer) clearTimeout(autosaveTimer);
  if (flushTimer) clearTimeout(flushTimer);
  // (after the last round's words and totals are in the store)
  setTimeout(() => {
    r.totals = totalsOf(useGameStore.getState(), r.startedAt);
    r.end = state;
    r.info = { ...r.info, ...info };
    r.dropSave = PAUSABLE.includes(r.mode);
    // Kept before sending: closing the page now loses nothing. From now on
    // the box sends it (one sender for a game no longer in play)
    keepRun(plain(r));
    void r.chain.then(() => {
      keepRun(plain(r));
      return flushHistoryOutbox(currentRunId());
    });
  }, 50);
}

function onChange(s: State, prev: State) {
  if (run && !tracked(s) && s.mode !== "start") {
    end("abandoned", prev.mode);
    return;
  }

  // A round ended (its words are on the end of round's list)
  if (
    run &&
    s.lastLevelWords !== prev.lastLevelWords &&
    s.lastLevelWords.length > 0 &&
    (prev.mode === "game" || s.mode === "game")
  ) {
    run.pending.push(toRound(s.randomWord, s.lastLevelWords));
    liveWords = [];
    closedKey = roundLog?.key ?? null;
    roundLog = null;
    keepRun(plain(run));
    flushSoon();
  }

  if (s.mode === prev.mode) return;
  if (!run && tracked(s) && (s.mode === "loading" || s.mode === "game")) begin(s);
  else if (run && s.mode === "lost") end("finished", prev.mode);
  else if (run && s.mode === "start") end("abandoned", prev.mode);
  else if (run) {
    onScreen(s.mode);
    if (!BETWEEN.includes(s.mode)) return;
    run.totals = totalsOf(s, run.startedAt);
    flushSoon();
    autosaveSoon();
  }
}

/** The page hides or closes: the round being played and where it's left go
 *  now (what was already kept on the device stays there) */
let lastExit = 0;
function onHide() {
  const r = run;
  if (!r || r.gameId == null || r.gameId < 0 || Date.now() - lastExit < 2000) return;
  lastExit = Date.now();
  const s = useGameStore.getState();
  const current = s.mode === "game" && liveWords.length ? toRound(s.randomWord, liveWords) : null;
  // Only the round in play: finished rounds are kept on the device and go
  // with the next call (sending them here too would save them twice)
  const info = gameInfo(r, s.mode, true);
  if (info.exit) info.exit.away = true;
  updateGameRowOnExit(r.gameId, [], current, totalsOf(s, r.startedAt), info);
}

/** The page hides or shows: the time hidden, for the game and the round */
function onVisibility(hidden: boolean) {
  const now = Date.now();
  for (const t of [track, roundLog]) {
    if (!t) continue;
    if (hidden) t.hiddenSince ??= now;
    else if (t.hiddenSince != null) {
      t.hiddenMs += now - t.hiddenSince;
      t.hiddenSince = null;
    }
  }
}

let installed = false;
export function installGameRecorder() {
  // (the app being written: its games aren't anybody's history)
  if (installed || LOCAL_APP) return;
  installed = true;
  useGameStore.subscribe(onChange);
  if (typeof window === "undefined") return;
  window.addEventListener("pagehide", onHide);
  document.addEventListener("visibilitychange", () => {
    const hidden = document.visibilityState === "hidden";
    onVisibility(hidden);
    if (hidden) onHide();
  });
}

// ── For the screens and the saved games ─────────────────────────────────

/** GameScreen: the board's words as they are now (the round in play) */
export function noteLiveWords(words: Word[]) {
  if (run) liveWords = words;
}

/** GameScreen: the round's clock (its first start counts; the length is
 *  the latest, with the seconds won or lost) and its challenges. `screen`
 *  tells one round's screen from the next (a board word can come again) */
export function noteRoundClock(
  screen: string | number,
  word: string,
  startedAt: number,
  durationMs: number,
  tags: string[] = [],
  goal?: number,
) {
  if (!run) return;
  const key = `${screen}|${word}`;
  if (key === closedKey) return;
  if (!roundLog || roundLog.key !== key) {
    roundLog = {
      key,
      word,
      startedAt,
      durationMs,
      hits: new Map(),
      misses: [],
      repeats: 0,
      tags: [...tags],
      goal,
      hints: new Map(),
      lexio: [],
      lexioSeen: false,
      lexioFill: 0,
      lexioTiers: {},
      lexioExtra: 0,
      goldExtra: 0,
      points: null,
    scores: {},
      hiddenMs: 0,
      hiddenSince: typeof document !== "undefined" && document.visibilityState === "hidden" ? Date.now() : null,
    };
  } else {
    roundLog.durationMs = durationMs;
    for (const t of tags) if (!roundLog.tags.includes(t)) roundLog.tags.push(t);
  }
}

/** GameScreen: the board's letters show now (the first time counts) */
export function noteReveal() {
  if (roundLog && roundLog.revealAt == null) roundLog.revealAt = Date.now();
}

/** GameScreen: the letters showing in the word list (gift, hints, cards,
 *  MODO LEXIO's starts), one entry per letter */
export function noteHints(hints: readonly { word: string }[]) {
  const log = roundLog;
  if (!log) return;
  const count = new Map<string, number>();
  for (const h of hints) count.set(h.word, (count.get(h.word) ?? 0) + 1);
  const now = Date.now();
  for (const [word, n] of count) {
    const was = log.hints.get(word);
    if (!was) log.hints.set(word, [now, n]);
    else if (n > was[1]) was[1] = n;
  }
}

/** GameScreen: MODO LEXIO as it is now (INFINITO, BABEL with its cards) */
export function noteLexio(state: {
  mode: { since?: number; until: number; tier?: number } | null;
  fill: number;
  tiers: Record<string, number>;
  extra: number;
  gold: number;
}) {
  const log = roundLog;
  if (!log) return;
  log.lexioSeen = true;
  log.lexioFill = state.fill;
  log.lexioTiers = { ...state.tiers };
  log.lexioExtra = state.extra;
  log.goldExtra = state.gold;
  const m = state.mode;
  if (!m) return;
  const since = m.since ?? m.until;
  const tier = m.tier ?? 1;
  const last = log.lexio[log.lexio.length - 1];
  if (last && last.since === since && last.tier === tier) last.until = m.until;
  else if (log.lexio.length < 30) log.lexio.push({ since, until: m.until, tier });
}

/** GameScreen: the round's points as the screen shows them */
export function noteRoundPoints(points: number) {
  if (roundLog && Number.isFinite(points)) roundLog.points = points;
}

/** GameScreen: what each word found gave, everything in */
export function noteWordScores(scores: WordScores) {
  if (roundLog) roundLog.scores = scores;
}

/** GameScreen: a word sent (Enter), before the mode's own handling: a word
 *  of the board (its first time), one already found, or one not there */
export function noteAttempt(typed: string) {
  const log = roundLog;
  const word = typed.trim().toLowerCase();
  if (!run || !log || !word) return;
  const onBoard = liveWords.find((w) => w.word === word);
  if (!onBoard) {
    if (log.misses.length < MAX_MISSES && word.length <= MAX_MISS_LENGTH && !log.misses.includes(word)) {
      log.misses.push(word);
    }
  } else if (onBoard.guessed) log.repeats += 1;
  else if (!log.hits.has(word)) log.hits.set(word, Date.now());
}

/** The fields a saved game keeps of its run */
export function savedRunFields(): { runId?: string; history?: { gameId: number | null } } {
  return run
    ? { runId: run.runId, history: { gameId: run.gameId != null && run.gameId > 0 ? run.gameId : null } }
    : {};
}

/** The game in progress (its autosave isn't "a saved game" here) */
export const currentRunId = () => run?.runId ?? null;

/** GUARDAR Y SALIR: the game stays open (it goes on from its saved game);
 *  rounds not sent yet stay on the device */
export function detachGameRecorder() {
  if (autosaveTimer) clearTimeout(autosaveTimer);
  if (flushTimer) clearTimeout(flushTimer);
  const r = run;
  if (r) r.info = { ...r.info, ...gameInfo(r, "saved", false) };
  run = null;
  track = null;
  liveWords = [];
  roundLog = null;
  closedKey = null;
  if (!r) return;
  keepRun(plain(r));
  void r.chain.then(() => {
    keepRun(plain(r));
    return flushHistoryOutbox(currentRunId());
  });
}

/** A saved game goes on: its run again (with what this device still had
 *  waiting for it) */
export function resumeGameRecorder(saved: {
  gameMode: string;
  runId?: string;
  history?: { gameId: number | null };
  playedMs?: number;
}) {
  const s = useGameStore.getState();
  const startedAt = Date.now() - (saved.playedMs ?? 0);
  const waiting = saved.runId ? outboxRun(saved.runId) : null;
  run = {
    runId: saved.runId ?? newRunId(),
    mode: saved.gameMode,
    difficulty: s.gameDifficulty,
    language: getPlayLanguage(),
    name: soloPlayName(),
    challengeNumber: null,
    startedAt: waiting?.startedAt ?? startedAt,
    gameId: waiting?.gameId ?? saved.history?.gameId ?? null,
    pending: waiting?.pending ?? [],
    totals: totalsOf(s, startedAt),
    chain: Promise.resolve(),
  };
  track = newTrack(s.mode);
}

/** A saved game dropped from its menu: its row ends as abandoned */
export function abandonSavedRun(saved: { runId?: string; history?: { gameId: number | null } }) {
  const id = saved.history?.gameId;
  if (saved.runId) removeRun(saved.runId);
  if (id != null) updateGameRow(id, [], null, null, "abandoned").catch(() => undefined);
}

/** (tests) */
export const _setHidden = onVisibility;
/** (tests) */
export const _pageHides = onHide;
/** (tests) */
export const _resetRecorder = () => {
  run = null;
  track = null;
  liveWords = [];
  roundLog = null;
  closedKey = null;
};
