/**
 * SPRINT running on this device: picks the boards, moves the clock, takes
 * the words and ends the game. The rules are in ./engine, the room's
 * messages in ./room.
 */
import useSprintStore, { noteSprintScore, type SprintKind, type SprintPlayer, type Standing } from "../../store/useSprintStore";
import useGameStore from "../../store/useGameStore";
import { useRoomRealtimeStore, isPlayerOnline, roomRealtime } from "../../realtime/roomRealtime";
import { getLanguageConstants } from "../../constant";
import { loadWordList, type WordListKey } from "../../data/wordLists";
import { getPlayLanguage } from "../../i18n/playLanguage";
import { pickBoard } from "../../utils/pickBoard";
import { recentWords, rememberBoard } from "../../utils/recentWords";
import { sfx } from "../../utils/sfx";
import { soloPlayName } from "../../utils/soloName";
import { fetchGroupBest, insertRunScore } from "../../services/runScores";
import { fetchOwnRank } from "../../services/ownRank";
import useAuthStore from "../../store/useAuthStore";
import { saveSprintResult } from "../../services/gameHistory";
import { finishRoundToLost, setRoomPlayerCount, withRetry } from "../../services/multiplayer";
import { noteAttempt, noteHints, noteLiveWords, noteReveal, noteRoundClock, noteRoundPoints } from "../../history/recorder";
import {
  BREATHER_MS,
  INTRO_MS,
  SPRINT_MS,
  endLane,
  giftOf,
  laneScore,
  neededOn,
  newLane,
  resultTotal,
  sprintBoardSpec,
  submitWord,
  tickLane,
  type Lane,
  type LaneCtx,
  type SprintBoard,
  type SubmitResult,
} from "./engine";
import { levelLog, MAX_LEVELS, versusLevels, withMiss } from "./history";
import { phoneTick, phoneWord, settle, type PendingWord } from "./phone";
import { savedRoomGame, sendSprintAction, setSprintActionHandler, type SprintAction } from "./room";
import type Word from "../../types/Word";

const TICK_MS = 100;
/** VERSUS: a player tells how it's doing at least this often… */
const BEAT_MS = 2000;
/** …and one not heard from for this long isn't waited for */
const GONE_MS = 12_000;
/** The end's sign crosses the screen before the end screen */
export const END_SIGN_MS = 1750;
/** Boards always picked ahead of the level being played (VERSUS: ahead of
 *  whoever goes first) */
const AHEAD = 3;
/** VERSUS picks this many in the waiting room, so the host's device has
 *  nothing to do while it plays */
const VERSUS_BOARDS = 14;

const store = () => useSprintStore.getState();
const game = () => useGameStore.getState();
const isHost = () => game().players === "multi" && game().role === "host";
const isPhone = () => game().players === "multi" && game().role === "player";
const letterPoints = () => getLanguageConstants(getPlayLanguage()).POINTS_PER_LETTER as Record<string, number>;

/** Players sharing one lane (they are asked for more words) */
export const laneSize = () => {
  const { kind, players } = store();
  return kind === "coop" ? Math.max(1, players.length) : 1;
};

export const laneCtx = (lane: Lane): LaneCtx => {
  const { boards, readyAt } = store();
  return {
    board: boards[lane.level - 1],
    nextReadyAt: boards[lane.level] ? (readyAt[lane.level] ?? 0) : undefined,
    letterPoints: letterPoints(),
    players: laneSize(),
  };
};

// ── Boards ───────────────────────────────────────────────────────────────
let picking = 0;

/** Picks boards one at a time, leaving the page free between them, until
 *  there are `upTo`; resolves when `first` of them are there */
async function pickBoards(runId: string, upTo: number) {
  const mine = ++picking;
  const language = getPlayLanguage() === "en" ? "en" : "es";
  const difficulty = game().gameDifficulty === "daily" ? "easy" : game().gameDifficulty;
  const [words, easyWords] = await Promise.all([
    loadWordList(`${language}-${difficulty}` as WordListKey),
    loadWordList(`${language}-easy`),
  ]);
  const current = () => mine === picking && store().runId === runId;
  while (current() && store().boards.length < upTo) {
    const { boards } = store();
    const { word, possibleWords } = pickBoard({
      words,
      easyWords,
      board: sprintBoardSpec(boards.length + 1, laneSize()),
      rareLetters: getLanguageConstants(language).RARE_LETTERS,
      previousRoundsWords: boards.map((b) => b.word),
      seenWords: recentWords(),
    });
    store().patch({ boards: [...boards, { word, words: possibleWords }] });
    await new Promise((r) => setTimeout(r, 30));
  }
}

const morePicked = (level: number) => {
  const { runId, boards } = store();
  if (!isPhone() && boards.length < level + AHEAD)
    pickBoards(runId, level + AHEAD).catch((e) => console.error("SPRINT boards:", e));
};

const newRunId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** The player's best game on any device, from the ranking: the record kept
 *  here only knows the ones played here, and said NEW RECORD! below one made
 *  on the computer. Asked as the game starts, so it's there when it ends */
async function learnRecord() {
  const { gameDifficulty, playerName } = game();
  const language = getPlayLanguage();
  try {
    const best = await fetchOwnRank({
      mode: "sprint",
      difficulty: gameDifficulty,
      language,
      name: playerName,
      weekly: false,
      who: useAuthStore.getState().profile?.id ?? "guest",
    });
    if (best) noteSprintScore(language, gameDifficulty, { score: Number(best.score), level: Number(best.level) });
  } catch {
    /* no connection: the one on this device */
  }
}

/** COOPERATIVO, host: the group's best game, from the ranking (it goes to the
 *  phones with the game). Without it, no NEW RECORD! */
async function learnGroupRecord(runId: string) {
  const { room } = useRoomRealtimeStore.getState();
  const best = await fetchGroupBest({
    mode: "sprint",
    difficulty: game().gameDifficulty,
    language: getPlayLanguage(),
    name: room?.name || game().playerName,
    clanId: room?.clan?.id,
  });
  if (best && store().runId === runId) store().patch({ bestBefore: best });
}

/** A fresh game and its first boards (the countdown, or the waiting room) */
export function prepareSprint(kind: SprintKind, players: SprintPlayer[] = []): Promise<void> {
  stopClock();
  store().reset();
  const runId = newRunId();
  store().patch({ kind, players, runId });
  if (kind === "solo") void learnRecord();
  else if (kind === "coop") void learnGroupRecord(runId);
  return pickBoards(runId, kind === "versus" ? VERSUS_BOARDS : AHEAD).catch((e) => {
    console.error("SPRINT boards:", e);
  });
}

// ── The clock ────────────────────────────────────────────────────────────
let clock: ReturnType<typeof setInterval> | null = null;
let ending = false;
/** VERSUS, host: when each player was last heard from */
let heard: Record<number, number> = {};
let beatAt = 0;

export function stopClock() {
  if (clock) clearInterval(clock);
  clock = null;
  ending = false;
}
function runClock() {
  stopClock();
  clock = setInterval(tick, TICK_MS);
}

/** I play a lane on this device (not the main screen, nor COOPERATIVO's
 *  phones: the host runs theirs) */
const runsLane = () => {
  const { kind, players } = store();
  if (kind === "solo") return true;
  if (kind === "coop") return isHost();
  return players.some((p) => p.id === game().playerId);
};

/** Starts the game prepared (its first board must be there) */
export function startSprint() {
  const s = store();
  if (s.status !== "idle" || !s.boards.length) return;
  const startedAt = Date.now();
  misses = {};
  heard = Object.fromEntries(s.players.map((p) => [p.id, startedAt]));
  setSprintActionHandler(handleAction);
  s.patch({
    status: "playing",
    startedAt,
    logs: {},
    standings:
      s.kind === "versus"
        ? Object.fromEntries(s.players.map((p) => [p.id, { id: p.id, score: 0, level: 1, words: 0, over: false }]))
        : {},
    lane: runsLane() ? newLane(startedAt + INTRO_MS) : null,
  });
  if (runsLane()) onLevelStart();
  runClock();
}

/** VERSUS: whoever comes in later than this watches it (the others would
 *  be left waiting for their two minutes and a half) */
const LATE_MS = 30_000;

/** Host: somebody has come in with the game on */
export function admitLate(comers: SprintPlayer[]) {
  const s = store();
  if (s.status !== "playing" || s.kind === "solo") return;
  const now = Date.now();
  if (s.kind === "versus" && now - s.startedAt > LATE_MS) return;
  const added = comers.filter((c) => !s.players.some((p) => p.id === c.id));
  if (!added.length) return;
  for (const p of added) heard[p.id] = now;
  s.patch({
    players: [...s.players, ...added],
    ...(s.kind === "versus"
      ? {
          standings: {
            ...s.standings,
            ...Object.fromEntries(added.map((p) => [p.id, { id: p.id, score: 0, level: 1, words: 0, over: false }])),
          },
        }
      : {}),
  });
}

/** VERSUS, a phone: the host's game is on, my lane starts (or goes on after
 *  a reload) */
export function joinVersus(code: string) {
  const s = store();
  if (s.kind !== "versus" || s.status !== "playing" || s.lane || !s.boards.length || !runsLane()) return;
  const saved = savedRoomGame(code);
  const mine = saved?.runId === s.runId && saved.lane ? saved : null;
  const now = Date.now();
  misses = {};
  s.patch({ lane: mine?.lane ?? newLane(now + INTRO_MS), startedAt: mine?.startedAt ?? now, logs: mine?.logs ?? {} });
  onLevelStart();
  runClock();
}

/** Host after a reload: its game as it was, the clock having run meanwhile */
export function resumeHostGame(code: string): boolean {
  const saved = savedRoomGame(code);
  if (!saved || saved.status === "idle" || store().status !== "idle") return false;
  const now = Date.now();
  heard = Object.fromEntries(saved.players.map((p) => [p.id, now]));
  setSprintActionHandler(handleAction);
  store().patch({ ...saved, startedAt: saved.startedAt ?? now, logs: saved.logs ?? {} });
  if (saved.status === "playing") runClock();
  return true;
}

function tick() {
  const s = store();
  if (s.status !== "playing") return;
  const now = Date.now();
  catchUp(now);
  if (s.kind !== "versus") return;
  // (still here, though nothing changed)
  if (s.lane && now - beatAt >= BEAT_MS) tellStanding();
  if (isHost() && !ending && versusOver(now)) void endRoom();
}

/** The lane this device runs, up to now (after a while in the background
 *  several things may have happened) */
function catchUp(now: number) {
  if (!runsLane()) return;
  for (let i = 0; i < 4; i++) {
    const { lane } = store();
    if (!lane) return;
    const next = tickLane(lane, laneCtx(lane), now);
    if (next === lane) return;
    setLane(next);
  }
}

/** Everyone is done (or gone); or it has gone on for far too long */
function versusOver(now: number) {
  const { players, standings, startedAt } = store();
  const rt = useRoomRealtimeStore.getState();
  const waiting = players.filter((p) => {
    if (standings[p.id]?.over) return false;
    if (p.id === game().playerId) return true;
    const inRoom = rt.players.find((x) => x.id === p.id);
    if (!inRoom) return false;
    return now - (heard[p.id] ?? 0) < (isPlayerOnline(rt, inRoom) ? GONE_MS : GONE_MS / 2);
  });
  return waiting.length === 0 || now - startedAt > SPRINT_MS + 40 * (BREATHER_MS + INTRO_MS);
}

/** The lane moved: what follows from it */
function setLane(next: Lane) {
  const prev = store().lane;
  store().patch({ lane: next });
  if (!prev) return;
  if (next.found !== prev.found && next.found.length) recordWords(next);
  if (prev.phase === "play" && next.phase !== "play") logLevel(prev, next);
  if (next.phase === "breather" && prev.phase === "play") onLevelEnd(next);
  if (next.level !== prev.level) onLevelStart();
  if (next.phase === "play" && next.hints !== prev.hints) recordHints(next);
  if (store().kind === "versus" && (next.phase !== prev.phase || next.found !== prev.found)) tellStanding();
  if (next.phase === "over" && prev.phase !== "over") onLaneOver();
}

function tellStanding() {
  const { lane, runId } = store();
  if (!lane) return;
  beatAt = Date.now();
  sendSprintAction({
    type: "standing",
    runId,
    standing: { score: laneScore(lane), level: lane.level, words: lane.words, over: lane.phase === "over" },
  });
}

// ── Each level: for the end screen and, in rooms, the history ────────────
/** Words written on this level that aren't on its board, by player */
let misses: Record<string, string[]> = {};

/** The lane this device runs has left a level behind */
function logLevel(before: Lane, after: Lane) {
  const { kind, boards, logs, runId } = store();
  const board = boards[before.level - 1];
  const id = kind === "versus" ? game().playerId : 0;
  if (!board || id === null) return;
  const levels = [...(logs[id] ?? []), levelLog(board, before, after, neededOn(before, laneCtx(before)), id, misses)];
  misses = {};
  store().patch({ logs: { ...logs, [id]: levels } });
  // (before its standing: the host ends the game when everyone is over)
  if (kind === "versus" && isPhone()) sendSprintAction({ type: "log", runId, levels });
}

// ── Words ────────────────────────────────────────────────────────────────

/** A word written on this device; what to answer on its field */
export function writeWord(raw: string): SubmitResult {
  const { lane, kind } = store();
  if (!lane) return "closed";
  if (kind === "solo") noteAttempt(raw);
  const me = kind === "coop" ? (game().playerId ?? undefined) : undefined;
  // (COOPERATIVO's phones: ahead of the host)
  const write = kind === "coop" && isPhone() ? phoneWord : submitWord;
  const { lane: next, result } = write(lane, laneCtx(lane), raw, Date.now(), me);
  if (result === "wrong" && kind !== "solo") {
    if (kind === "coop" && isPhone()) sendSprintAction({ type: "miss", level: lane.level, word: raw });
    else misses = withMiss(misses, game().playerId ?? 0, raw);
  }
  if (result !== "ok") return result;
  // COOPERATIVO's phones: on screen at once; the host counts it (two may
  // write it at the same time)
  if (kind === "coop" && isPhone()) {
    const now = Date.now();
    const word = raw.trim().toLowerCase();
    pending.push({ level: lane.level, word, at: now, sentAt: now });
    sendSprintAction({ type: "word", level: lane.level, word });
    store().patch({ lane: next });
  } else setLane(next);
  return "ok";
}

// ── COOPERATIVO, the phones (./phone) ────────────────────────────────────
/** Words written here the host hasn't counted yet */
let pending: PendingWord[] = [];
/** One not counted by then is sent again (twice does no harm) */
const SEND_AGAIN_MS = 800;

/** The host's lane has come */
export function takeRoomLane(hostLane: Lane | null) {
  if (!hostLane) pending = [];
  const got = hostLane && settle(hostLane, pending, laneCtx, game().playerId ?? undefined, Date.now());
  if (got) pending = got.pending;
  store().patch({ lane: got?.lane ?? null });
}

/** Every little while: the breather ends, words not counted go again */
export function tickPhone() {
  const { kind, status, lane } = store();
  if (kind !== "coop" || status !== "playing" || !lane) return;
  const now = Date.now();
  const next = phoneTick(lane, laneCtx, now);
  if (next !== lane) store().patch({ lane: next });
  for (const p of pending) {
    if (now - p.sentAt < SEND_AGAIN_MS) continue;
    p.sentAt = now;
    sendSprintAction({ type: "word", level: p.level, word: p.word });
  }
}

/** Host: what the phones send */
function handleAction(from: number, action: SprintAction) {
  const s = store();
  if (s.status !== "playing") return;
  if (action.type === "word") {
    if (s.kind !== "coop") return;
    // (this device may have been asleep: the level it's on, first)
    catchUp(Date.now());
    const mine = store().lane;
    // (a word for a level already passed: too late)
    if (!mine || action.level !== mine.level) return;
    const { lane, result } = submitWord(mine, laneCtx(mine), action.word, Date.now(), from);
    if (result === "ok") setLane(lane);
    return;
  }
  if (action.type === "miss") {
    if (s.kind === "coop" && action.level === s.lane?.level && typeof action.word === "string")
      misses = withMiss(misses, from, action.word);
    return;
  }
  if (s.kind !== "versus" || action.runId !== s.runId || !s.players.some((p) => p.id === from)) return;
  heard[from] = Date.now();
  if (action.type === "log") {
    // (never fewer than it had: messages may come late)
    if (Array.isArray(action.levels) && action.levels.length > (s.logs[from]?.length ?? 0))
      s.patch({ logs: { ...s.logs, [from]: action.levels.slice(0, MAX_LEVELS) } });
    return;
  }
  const was = s.standings[from];
  const now: Standing = { id: from, ...action.standing };
  if (was && was.score === now.score && was.level === now.level && was.words === now.words && was.over === now.over) return;
  s.patch({ standings: { ...s.standings, [from]: now } });
  // The boards go ahead of whoever goes first
  morePicked(now.level);
}

// ── Along the way ────────────────────────────────────────────────────────

/** The current board as the word list shows it */
export const boardWordsOf = (board: SprintBoard, lane: Lane): Word[] =>
  board.words.map((word) => ({ word, guessed: lane.found.some((f) => f.word === word) }));

/** Alone: the game's numbers also in the game store, where the history
 *  recorder and the exit window look */
const solo = () => store().kind === "solo";

function recordHints(lane: Lane) {
  const board = store().boards[lane.level - 1];
  if (solo() && board) noteHints([...giftOf(board, lane.level), ...lane.hints]);
}

function recordWords(lane: Lane) {
  const board = store().boards[lane.level - 1];
  if (solo() && board) noteLiveWords(boardWordsOf(board, lane));
}

function onLevelStart() {
  const { lane, boards } = store();
  const board = lane && boards[lane.level - 1];
  if (!lane || !board) return;
  if (!isPhone()) morePicked(lane.level);
  rememberBoard(board.word, board.words);
  if (!solo()) return;
  useGameStore.setState({ randomWord: board.word, possibleWords: board.words, level: lane.level });
  noteRoundClock(lane.level, board.word, lane.since, lane.leftMs, [], neededOn(lane, laneCtx(lane)));
  noteReveal();
  recordWords(lane);
  recordHints(lane);
}

function recordRound(lane: Lane, points: number) {
  const board = store().boards[lane.level - 1];
  if (!solo() || !board) return;
  const s = game();
  noteRoundPoints(points);
  useGameStore.setState({
    totalPoints: laneScore(lane),
    numberOfRounds: s.numberOfRounds + 1,
    lastLevelWords: boardWordsOf(board, lane),
  });
}

function onLevelEnd(lane: Lane) {
  sfx("goal", { volume: 0.7 });
  const last = lane.results[lane.results.length - 1];
  recordRound(lane, resultTotal(last));
}

function onLaneOver() {
  const { lane, kind } = store();
  if (!lane) return;
  if (kind === "solo") {
    // (given up in the breather: that level is already there)
    if (!lane.results.some((r) => r.level === lane.level))
      recordRound(lane, lane.banked - lane.results.reduce((n, r) => n + resultTotal(r), 0));
    endSolo(lane);
  } else if (kind === "coop" && isHost()) void endRoom();
}

/** RENDIRSE (alone): the game ends now, saved as it is */
export function giveUpSprint() {
  const { lane, status } = store();
  if (status !== "playing" || !lane || !solo()) return;
  setLane(endLane(lane, Date.now()));
}

// ── The end ──────────────────────────────────────────────────────────────

const details = (lane: Lane) => ({
  rounds: lane.results.length + (lane.found.length && !lane.results.some((r) => r.level === lane.level) ? 1 : 0),
  words: lane.words,
  bonus: lane.results.reduce((n, r) => n + r.bonus, 0),
  // (clock left: 0 unless it was given up)
  left: Math.round(lane.leftMs),
  levels: lane.results,
});

function endSolo(lane: Lane) {
  stopClock();
  ending = true;
  const { gameDifficulty } = game();
  const language = getPlayLanguage();
  const score = laneScore(lane);
  const { runId, startedAt } = store();
  useSprintStore.setState({ bestBefore: noteSprintScore(language, gameDifficulty, { score, level: lane.level }) });
  useGameStore.setState({ totalPoints: score, level: lane.level });
  insertRunScore({
    mode: "sprint",
    difficulty: gameDifficulty,
    language,
    name: soloPlayName(),
    players: "single",
    score,
    level: lane.level,
    won: false,
    durationMs: Date.now() - startedAt,
    details: details(lane),
  })
    .then(({ error }) => {
      if (error) console.error("Error saving SPRINT score:", error);
    })
    .catch((e) => console.error("Error saving SPRINT score:", e));
  // (the sign first; not if the player has left meanwhile)
  setTimeout(() => {
    if (store().runId !== runId || game().mode !== "game") return;
    store().patch({ status: "done" });
    game().setMode("lost");
  }, END_SIGN_MS);
}

/** Host: the room's game is over. Its score or its podium is saved, then
 *  the room ends for everyone */
async function endRoom() {
  if (ending) return;
  stopClock();
  ending = true;
  const { kind, lane, players, runId, startedAt } = store();
  const durationMs = Date.now() - startedAt;
  const g = game();
  const code = g.roomCode;
  await new Promise((r) => setTimeout(r, END_SIGN_MS));
  if (store().runId !== runId) return;
  // (as they are now: the last ones may have come with the sign up)
  const { standings, logs } = store();
  store().patch({ status: "done" });
  try {
    if (kind === "coop" && lane) {
      await setRoomPlayerCount(code, players.length);
      const { error } = await insertRunScore({
        mode: "sprint",
        difficulty: g.gameDifficulty,
        language: getPlayLanguage(),
        name: useRoomRealtimeStore.getState().room?.name || g.playerName,
        players: "multi",
        score: laneScore(lane),
        level: lane.level,
        won: false,
        durationMs,
        details: { ...details(lane), room: code, players: players.map((p) => p.name) },
      });
      if (error) console.error("Error saving SPRINT score:", error);
      await saveSprintResult(
        code,
        "coop",
        players.map((p) => ({ id: p.id, score: lane.byPlayer[p.id] ?? 0 })),
        logs[0] ?? [],
        durationMs,
      );
    } else if (kind === "versus") {
      await saveSprintResult(
        code,
        "versus",
        players.map((p) => ({ id: p.id, score: standings[p.id]?.score ?? 0, level: standings[p.id]?.level ?? 1 })),
        versusLevels(logs),
        durationMs,
      );
    }
  } catch (e) {
    console.error("Error saving SPRINT result:", e);
  }
  await withRetry(() => finishRoundToLost(code));
  await roomRealtime.resync();
  if (store().runId === runId && game().roomCode === code) game().setMode("lost");
}

/** Leaving the game or the room */
export function resetSprint() {
  picking++;
  pending = [];
  stopClock();
  setSprintActionHandler(null);
  store().reset();
}
