/**
 * SPRINT in a room.
 *
 * - The host has the game ("sprint" broadcast): how it's played, its boards,
 *   who plays, and COOPERATIVO's lane or VERSUS's standings. Sent when it
 *   changes, every few seconds and when a phone asks ("sprint_request").
 * - COOPERATIVO: the host runs the one lane; the phones send their words
 *   ("sprint_action") and see it move.
 * - VERSUS: each device runs its own lane over the same boards, at its own
 *   pace, and tells the host how it's doing.
 * - Nothing of a game in play is in the database; a reload keeps it in this
 *   tab (sessionStorage), the clock running meanwhile.
 */
import useSprintStore, { type SprintKept, type SprintRunState, type Standing } from "../../store/useSprintStore";
import useGameStore from "../../store/useGameStore";
import { roomRealtime, useRoomRealtimeStore } from "../../realtime/roomRealtime";
import type { Lane } from "./engine";
import type { LevelLog } from "./history";

const RESEND_MS = 3000;
/** (VERSUS sends its boards along with the standings: less often) */
const THROTTLE_MS = { solo: 100, coop: 100, versus: 400 };

export type SprintAction =
  /** COOPERATIVO: a word, for that level's board */
  | { type: "word"; level: number; word: string }
  /** …and one that isn't on it (only for the history) */
  | { type: "miss"; level: number; word: string }
  /** VERSUS: how I'm doing (also every couple of seconds: still here) */
  | { type: "standing"; runId: string; standing: Omit<Standing, "id"> }
  /** VERSUS: my levels so far, for the history (always all of them: a
   *  message may get lost) */
  | { type: "log"; runId: string; levels: LevelLog[] };

interface ActionMessage {
  from: number;
  action: SprintAction;
}

/** Clocks differ between devices: times go as "how long ago" */
type SentLane = Omit<Lane, "since" | "lastAt"> & { sinceAgo: number; lastAgo: number };
type SprintMessage = Omit<SprintRunState, "lane"> & {
  lane: SentLane | null;
  /** COOPERATIVO, over: its levels, for the phones' end screen */
  logs?: SprintKept["logs"];
};

const sentLane = ({ since, lastAt, ...lane }: Lane): SentLane => ({
  ...lane,
  sinceAgo: Date.now() - since,
  lastAgo: Date.now() - lastAt,
});
const receivedLane = ({ sinceAgo, lastAgo, ...lane }: SentLane): Lane => ({
  ...lane,
  since: Date.now() - sinceAgo,
  lastAt: Date.now() - lastAgo,
});

const runState = (): SprintRunState => {
  const { kind, status, runId, boards, players, lane, standings } = useSprintStore.getState();
  return { kind, status, runId, boards, players, lane, standings };
};

const snapshot = (): SprintMessage => {
  const s = runState();
  // (VERSUS: the lane is each one's own)
  const over = s.kind === "coop" && s.status === "done";
  return {
    ...s,
    lane: s.kind === "coop" && s.lane ? sentLane(s.lane) : null,
    ...(over ? { logs: useSprintStore.getState().logs } : {}),
  };
};

const savedKey = (code: string) => `lexio-sprint:${code}`;

/** This tab's game in this room, for a reload */
export function saveRoomGame(code: string) {
  try {
    const { startedAt, logs } = useSprintStore.getState();
    sessionStorage.setItem(savedKey(code), JSON.stringify({ ...runState(), startedAt, logs }));
  } catch {
    /* storage full or blocked: only a reload would lose it */
  }
}
export function savedRoomGame(code: string): (SprintRunState & Partial<SprintKept>) | null {
  try {
    const run = JSON.parse(sessionStorage.getItem(savedKey(code)) ?? "null") as
      | (SprintRunState & Partial<SprintKept>)
      | null;
    return run?.runId ? run : null;
  } catch {
    return null;
  }
}

let actionHandler: ((from: number, action: SprintAction) => void) | null = null;
export const setSprintActionHandler = (h: typeof actionHandler) => {
  actionHandler = h;
};

/** Host: sends the game to everyone while the room is open */
export function startHostSync(code: string): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const send = () => {
    timer = null;
    // (still in the waiting room: only how it will be played)
    const waiting = useSprintStore.getState().status === "idle";
    if (waiting && !useSprintStore.getState().runId) return;
    roomRealtime.sendEvent("sprint", waiting ? { ...snapshot(), boards: [] } : snapshot());
    if (!waiting) saveRoomGame(code);
  };
  const schedule = () => {
    if (!timer) timer = setTimeout(send, THROTTLE_MS[useSprintStore.getState().kind]);
  };
  const unsubStore = useSprintStore.subscribe((s, prev) => {
    // (VERSUS: a host that plays moves its own lane, nobody else needs it)
    const laneMoved = s.lane !== prev.lane && s.kind === "coop";
    if (laneMoved || s.status !== prev.status || s.boards !== prev.boards || s.standings !== prev.standings || s.players !== prev.players)
      schedule();
    else if (s.lane !== prev.lane) saveRoomGame(code);
  });
  const interval = setInterval(send, RESEND_MS);
  const offRequest = roomRealtime.onEvent("sprint_request", send);
  const offAction = roomRealtime.onEvent("sprint_action", (payload) => {
    const m = payload as ActionMessage;
    if (!m?.action || typeof m.from !== "number") return;
    actionHandler?.(m.from, m.action);
  });
  const unsubOnline = useRoomRealtimeStore.subscribe((s, prev) => {
    if (Object.keys(s.online).length > Object.keys(prev.online).length) schedule();
  });
  send();
  return () => {
    if (timer) clearTimeout(timer);
    clearInterval(interval);
    unsubStore();
    offRequest();
    offAction();
    unsubOnline();
  };
}

/** Phone: keeps its copy of the game up to date (never its own lane, which
 *  it keeps for a reload: its clock doesn't start again) */
export function startPlayerSync(code: string): () => void {
  const unsubStore = useSprintStore.subscribe((s, prev) => {
    if (s.kind === "versus" && s.lane && s.lane !== prev.lane) saveRoomGame(code);
  });
  const off = roomRealtime.onEvent("sprint", (payload) => {
    const m = payload as SprintMessage;
    if (!m || typeof m.runId !== "string" || !Array.isArray(m.boards)) return;
    const now = useSprintStore.getState();
    const { lane, ...run } = m;
    const fresh = m.runId !== now.runId;
    now.patch({
      ...run,
      // (the same boards: keep them, so nothing on screen starts again)
      boards: !fresh && m.boards.length === now.boards.length ? now.boards : m.boards,
      lane: m.kind === "coop" ? (lane ? receivedLane(lane) : null) : fresh ? null : now.lane,
    });
  });
  const ask = () => roomRealtime.sendEvent("sprint_request", {});
  const unsubConn = useRoomRealtimeStore.subscribe((s, prev) => {
    if (s.connection === "connected" && prev.connection !== "connected") ask();
  });
  ask();
  return () => {
    off();
    unsubStore();
    unsubConn();
  };
}

/** What this player does: the host at once, the phones by the room */
export function sendSprintAction(action: SprintAction) {
  const { playerId, role } = useGameStore.getState();
  if (playerId === null) return;
  if (role === "host") actionHandler?.(playerId, action);
  else roomRealtime.sendEvent("sprint_action", { from: playerId, action } satisfies ActionMessage);
}
