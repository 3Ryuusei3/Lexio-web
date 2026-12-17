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
 *   page hides the round being played (keepalive, so it gets there)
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
import { getPlayLanguage } from "../i18n/playLanguage";
import { soloPlayName } from "../utils/soloName";
import type Word from "../types/Word";
import { getDeviceId } from "../utils/deviceId";
import {
  autosaveGameRow,
  updateGameRow,
  updateGameRowOnExit,
  type GameEnd,
  type GameTotals,
  type HistoryRound,
} from "../services/gameHistory";
import { flushHistoryOutbox, keepRun, outboxRun, removeRun, sendRun, type OutboxRun } from "./outbox";

type State = ReturnType<typeof useGameStore.getState>;

const TRACKED = ["infinite", "daily", "arcade", "babel"];
const PAUSABLE = ["infinite", "arcade", "babel"];
/** BABEL's screens between floors (where it can be saved) */
const BETWEEN = ["lobby", "floor", "choice", "next", "shop", "event"];

interface Run extends OutboxRun {
  /** Calls to the server, one after the other */
  chain: Promise<void>;
}

let run: Run | null = null;
let liveWords: Word[] = [];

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
  /** The board word: a new one starts a new log */
  word: string;
  /** The clock's start (the first one seen: later shifts don't move it) */
  startedAt: number;
  durationMs: number;
  /** First time each board word was typed while not found */
  hits: Map<string, number>;
  misses: string[];
  repeats: number;
}

let roundLog: RoundLog | null = null;

const toRound = (word: string, words: Word[]): HistoryRound => {
  const found = words.filter((x) => x.guessed).map((x) => x.word);
  const log = roundLog && roundLog.word === word ? roundLog : null;
  if (!log) return { w: word, f: found, n: words.length };
  const at = (w: string) => log.hits.get(w) ?? Infinity;
  // (stable: words with no time keep the board's order, at the end)
  const ordered = [...found].sort((a, b) => at(a) - at(b));
  return {
    w: word,
    f: ordered,
    n: words.length,
    t: ordered.map((w) => (log.hits.has(w) ? Math.max(0, Math.round(at(w) - log.startedAt)) : null)),
    ...(log.misses.length ? { x: [...log.misses] } : {}),
    ...(log.repeats ? { r: log.repeats } : {}),
    e: Math.max(0, Math.round(Date.now() - log.startedAt)),
    d: Math.round(log.durationMs),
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
    const result = await sendRun(box);
    // (sendRun moved the run on: what was sent, the game's id). The end is
    // only cleared if it's the one this call carried: the game may have
    // ended while it was on its way
    r.gameId = box.gameId;
    r.pending = box.pending;
    if (r.end === sentEnd) r.end = box.end;
    if (r.dropSave === sentDrop) r.dropSave = box.dropSave;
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
  // (on the device first: a page closed before the row is made still counts)
  keepRun(plain(run));
  void flush(run);
}

function end(state: GameEnd) {
  const r = run;
  if (!r) return;
  run = null;
  liveWords = [];
  roundLog = null;
  if (autosaveTimer) clearTimeout(autosaveTimer);
  if (flushTimer) clearTimeout(flushTimer);
  // (after the last round's words and totals are in the store)
  setTimeout(() => {
    r.totals = totalsOf(useGameStore.getState(), r.startedAt);
    r.end = state;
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
    end("abandoned");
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
    roundLog = null;
    keepRun(plain(run));
    flushSoon();
  }

  if (s.mode === prev.mode) return;
  if (!run && tracked(s) && (s.mode === "loading" || s.mode === "game")) begin(s);
  else if (run && s.mode === "lost") end("finished");
  else if (run && s.mode === "start") end("abandoned");
  else if (run && BETWEEN.includes(s.mode)) {
    run.totals = totalsOf(s, run.startedAt);
    flushSoon();
    autosaveSoon();
  }
}

/** The page hides or closes: the round being played goes now (what was
 *  already kept on the device stays there) */
let lastExit = 0;
function onHide() {
  const r = run;
  if (!r || r.gameId == null || r.gameId < 0 || Date.now() - lastExit < 2000) return;
  lastExit = Date.now();
  const s = useGameStore.getState();
  const current = s.mode === "game" && liveWords.length ? toRound(s.randomWord, liveWords) : null;
  if (!current) return;
  // Only the round in play: finished rounds are kept on the device and go
  // with the next call (sending them here too would save them twice)
  updateGameRowOnExit(r.gameId, [], current, totalsOf(s, r.startedAt));
}

let installed = false;
export function installGameRecorder() {
  if (installed) return;
  installed = true;
  useGameStore.subscribe(onChange);
  if (typeof window === "undefined") return;
  window.addEventListener("pagehide", onHide);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") onHide();
  });
}

// ── For the screens and the saved games ─────────────────────────────────

/** GameScreen: the board's words as they are now (the round in play) */
export function noteLiveWords(words: Word[]) {
  if (run) liveWords = words;
}

/** GameScreen: the round's clock (its first start counts; the length is
 *  the latest, with the seconds won or lost). A new board word, a new log */
export function noteRoundClock(word: string, startedAt: number, durationMs: number) {
  if (!run) return;
  if (!roundLog || roundLog.word !== word) {
    roundLog = { word, startedAt, durationMs, hits: new Map(), misses: [], repeats: 0 };
  } else roundLog.durationMs = durationMs;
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
  run = null;
  liveWords = [];
  roundLog = null;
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
}

/** A saved game dropped from its menu: its row ends as abandoned */
export function abandonSavedRun(saved: { runId?: string; history?: { gameId: number | null } }) {
  const id = saved.history?.gameId;
  if (saved.runId) removeRun(saved.runId);
  if (id != null) updateGameRow(id, [], null, null, "abandoned").catch(() => undefined);
}

/** (tests) */
export const _resetRecorder = () => {
  run = null;
  liveWords = [];
  roundLog = null;
};
