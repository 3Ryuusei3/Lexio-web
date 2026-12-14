/**
 * Scores of games that ended without a connection: kept on the device and
 * sent when it comes back (see scoreUpload.ts). Only the queue lives here
 * (no service imports), so the services can add to it without a cycle.
 */
import { useSyncExternalStore } from "react";

const KEY = "woses-pending-scores";
// A phone left offline for weeks: the oldest go first
const MAX = 50;

/** What each kind of score is sent with (the service's own arguments) */
export type PendingScore =
  | { kind: "rooms"; args: RoomsScoreArgs }
  | { kind: "run"; args: Record<string, unknown> }
  | { kind: "daily"; args: Record<string, unknown> };

export interface RoomsScoreArgs {
  name: string;
  score: number;
  level: number;
  difficulty: string;
  language: string;
  createdAt: string;
  rounds: number;
  perfects: number;
}

export type QueuedScore = PendingScore & { id: string; at: number };

const listeners = new Set<() => void>();
let cache: QueuedScore[] | null = null;

export function readPendingScores(): QueuedScore[] {
  if (cache) return cache;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    cache = Array.isArray(raw) ? raw : [];
  } catch {
    cache = [];
  }
  return cache;
}

function write(list: QueuedScore[]) {
  cache = list;
  try {
    if (list.length) localStorage.setItem(KEY, JSON.stringify(list));
    else localStorage.removeItem(KEY);
  } catch {
    /* storage full / private mode: kept in memory for this visit */
  }
  listeners.forEach((l) => l());
}

export function queuePendingScore(score: PendingScore) {
  const item = {
    ...score,
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    at: Date.now(),
  } as QueuedScore;
  write([...readPendingScores(), item].slice(-MAX));
}

export function removePendingScore(id: string) {
  write(readPendingScores().filter((s) => s.id !== id));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Another tab sent (or added) some
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    cache = null;
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** How many games are waiting to be sent */
export const usePendingScoreCount = () =>
  useSyncExternalStore(subscribe, () => readPendingScores().length, () => 0);
