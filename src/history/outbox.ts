/**
 * Solo games that couldn't reach the history (offline), kept on the device
 * until they get there: the game's rounds and totals, how it ended and
 * whether its autosave must go. Sent when the app opens, when the network
 * comes back and when it comes back to the front (services/scoreUpload.ts,
 * before the queued scores, so each score finds its game). A game the
 * server refuses is dropped (it would be refused forever).
 */
import { isNetworkError, isOnline } from "../utils/online";
import {
  dropSavedGameRow,
  startGameRow,
  updateGameRow,
  type GameEnd,
  type GameInfo,
  type GameTotals,
  type HistoryRound,
} from "../services/gameHistory";

const KEY = "lexio-history-outbox";
// A phone offline for weeks: the oldest go first
const MAX = 30;

export interface OutboxRun {
  runId: string;
  mode: string;
  difficulty: string;
  language: string;
  name: string;
  challengeNumber: number | null;
  /** When it started (ms): the history's date, even when sent days later */
  startedAt: number;
  gameId: number | null;
  /** Rounds not in the database yet */
  pending: HistoryRound[];
  totals: GameTotals;
  end?: GameEnd;
  /** Its autosave goes once it's sent (it ended) */
  dropSave?: boolean;
  /** How it went besides its rounds (sent once, with the next call) */
  info?: GameInfo;
}

let cache: OutboxRun[] | null = null;

function read(): OutboxRun[] {
  if (cache) return cache;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    cache = Array.isArray(raw) ? raw : [];
  } catch {
    cache = [];
  }
  return cache;
}

function write(list: OutboxRun[]) {
  cache = list.slice(-MAX);
  try {
    if (cache.length) localStorage.setItem(KEY, JSON.stringify(cache));
    else localStorage.removeItem(KEY);
  } catch {
    /* storage full / private mode: kept in memory for this visit */
  }
}

/** Nothing left to send for it: out of the box */
const settled = (r: OutboxRun) => r.gameId != null && !r.pending.length && !r.end && !r.dropSave;

/** Keeps the run as it is now (or takes it out, when nothing is left) */
export function keepRun(r: OutboxRun) {
  const others = read().filter((x) => x.runId !== r.runId);
  write(settled(r) ? others : [...others, JSON.parse(JSON.stringify(r)) as OutboxRun]);
}

export const hasOutbox = () => read().length > 0;
export const outboxRun = (runId: string) => read().find((x) => x.runId === runId) ?? null;
export const removeRun = (runId: string) => write(read().filter((x) => x.runId !== runId));

/** A run that ended here but hasn't told the server yet (its autosave
 *  isn't a game to go on with) */
export const runEnded = (runId: string) => !!outboxRun(runId)?.end;

export type SendResult = "ok" | "retry" | "drop" | "busy";

/** Runs being sent right now (by the recorder or by the box): never two
 *  sends of one run at once, or it'd be saved twice */
const inFlight = new Set<string>();

/** Sends what the run has pending; the run is updated as it goes */
export async function sendRun(r: OutboxRun): Promise<SendResult> {
  if (inFlight.has(r.runId)) return "busy";
  inFlight.add(r.runId);
  try {
    return await sendRunNow(r);
  } finally {
    inFlight.delete(r.runId);
  }
}

async function sendRunNow(r: OutboxRun): Promise<SendResult> {
  try {
    const rounds = r.pending.slice();
    if (r.gameId == null) {
      r.gameId = await startGameRow({
        mode: r.mode,
        difficulty: r.difficulty,
        language: r.language,
        name: r.name,
        challengeNumber: r.challengeNumber,
        startedAt: r.startedAt,
        rounds,
        totals: r.totals,
      });
      r.pending.splice(0, rounds.length);
      // (no history in this database: nothing to keep)
      if (r.gameId == null) {
        r.gameId = -1;
        r.end = undefined;
      } else if (r.end || r.info) await updateGameRow(r.gameId, [], null, r.totals, r.end, r.info);
    } else if (r.gameId > 0) {
      await updateGameRow(r.gameId, rounds, null, r.totals, r.end, r.info);
      r.pending.splice(0, rounds.length);
    }
    r.end = undefined;
    r.info = undefined;
    if (r.dropSave) {
      await dropSavedGameRow(r.mode, r.runId);
      r.dropSave = false;
    }
    return "ok";
  } catch (e) {
    return isNetworkError(e) ? "retry" : "drop";
  }
}

let flushing: Promise<void> | null = null;

/** Sends the games waiting (not `skip`: the one being played here) */
export function flushHistoryOutbox(skip: string | null = null): Promise<void> {
  if (flushing) return flushing;
  if (!isOnline() || read().length === 0) return Promise.resolve();
  flushing = (async () => {
    for (const id of read().map((x) => x.runId)) {
      // (read again each time: the recorder may have moved it on meanwhile)
      const r = outboxRun(id);
      if (!r || id === skip || inFlight.has(id)) continue;
      const result = await sendRun(r);
      if (result === "busy") continue;
      if (result === "retry") {
        keepRun(r);
        return;
      }
      if (result === "drop") removeRun(r.runId);
      else keepRun(r);
    }
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}

/** (tests) */
export const _resetOutbox = () => write([]);
