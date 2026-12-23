/**
 * Sends the scores of games played offline (pendingScores.ts) once there's
 * a connection: on startup, when the network comes back and when the app
 * comes back to the front. In order; a score the server refuses is dropped
 * (it would be refused forever), one that can't reach it stays for later.
 */
import { isNetworkError, isOnline } from "../utils/online";
import { readPendingScores, removePendingScore, type QueuedScore } from "./pendingScores";
import { sendScoreWithNextId } from "./rooms";
import { sendRunScore, type NewRunScore } from "./runScores";
import { sendDailyChallengeScore, type DailyScoreParams } from "./dailyChallenge";
import { flushHistoryOutbox, hasOutbox } from "../history/outbox";
import { currentRunId } from "../history/recorder";
import { settleLeftDaily } from "../modes/daily/live";

function send(item: QueuedScore): Promise<{ error: unknown }> {
  switch (item.kind) {
    case "rooms":
      return sendScoreWithNextId(item.args);
    case "run":
      return sendRunScore(item.args as unknown as NewRunScore);
    case "daily":
      return sendDailyChallengeScore(item.args as unknown as DailyScoreParams);
  }
}

let flushing: Promise<void> | null = null;

export function flushPendingScores(): Promise<void> {
  if (flushing) return flushing;
  // (a daily challenge left halfway counts as it was)
  settleLeftDaily();
  if (!isOnline() || (readPendingScores().length === 0 && !hasOutbox())) return Promise.resolve();
  flushing = (async () => {
    // The history's games first (history/outbox): each score then finds
    // its game instead of making another
    await flushHistoryOutbox(currentRunId()).catch(() => undefined);
    for (const item of [...readPendingScores()]) {
      let error: unknown;
      try {
        ({ error } = await send(item));
      } catch (e) {
        error = e;
      }
      // Still no way through: the rest wait too
      if (isNetworkError(error)) return;
      if (error) console.error("Queued score refused:", error);
      removePendingScore(item.id);
    }
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}

/** Once, at startup (main.tsx) */
export function installScoreUpload() {
  const flush = () => void flushPendingScores();
  window.addEventListener("online", flush);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") flush();
  });
  // (after the first screen is up: nothing competes with the app's start)
  setTimeout(flush, 3000);
}
