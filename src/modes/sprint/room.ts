/**
 * SPRINT in a room.
 *
 * - The host has the game ("sprint" broadcast): how it's played, its boards,
 *   who plays, and COOPERATIVO's lane or VERSUS's standings. Sent when it
 *   changes, every few seconds and when a phone asks ("sprint_request").
 * - COOPERATIVO: the host runs the one lane; the phones send their words
 *   ("sprint_action") and go a little ahead of what it tells them (./phone).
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

/** Sent again though nothing changed (a message may get lost) */
const RESEND_MS = { solo: 3000, coop: 1500, versus: 3000 };
const RESEND_CHECK_MS = 500;
const PHONE_TICK_MS = 100;
/** Messages the phones work out the host's clock from */
const CLOCK_SAMPLES = 40;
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
type SentLane = Omit<Lane, "since" | "lastAt"> & {
  sinceAgo: number;
  lastAgo: number;
  /** (apps from before the golden letter read it) */
  goldHints: [];
};
type SprintMessage = Omit<SprintRunState, "lane"> & {
  lane: SentLane | null;
  /** The host's clock when it was sent (missing: an older app) */
  now?: number;
  /** COOPERATIVO, over: its levels, for the phones' end screen */
  logs?: SprintKept["logs"];
};

const sentLane = ({ since, lastAt, ...lane }: Lane, now: number): SentLane => ({
  ...lane,
  sinceAgo: now - since,
  lastAgo: now - lastAt,
  goldHints: [],
});
/** `sentAt`: when it was sent, in this device's time */
const receivedLane = ({ sinceAgo, lastAgo, ...lane }: SentLane, sentAt: number): Lane => ({
  ...lane,
  since: sentAt - sinceAgo,
  lastAt: sentAt - lastAgo,
});

/**
 * When the host's messages were sent, in this device's time. Each one takes
 * its own while to arrive, and counting from its arrival the clock jumped
 * back and forth: the fastest one of the last few tells the difference
 * between both clocks, and the rest go by it.
 */
export function hostClock() {
  let gaps: number[] = [];
  return (hostNow: number | undefined, now: number) => {
    if (typeof hostNow !== "number") return now;
    gaps = [...gaps.slice(1 - CLOCK_SAMPLES), now - hostNow];
    return hostNow + Math.min(...gaps);
  };
}

const runState = (): SprintRunState => {
  const { kind, status, runId, boards, players, lane, standings } = useSprintStore.getState();
  return { kind, status, runId, boards, players, lane, standings };
};

const snapshot = (): SprintMessage => {
  const s = runState();
  // (VERSUS: the lane is each one's own)
  const over = s.kind === "coop" && s.status === "done";
  const now = Date.now();
  return {
    ...s,
    now,
    lane: s.kind === "coop" && s.lane ? sentLane(s.lane, now) : null,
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
  let sentAt = 0;
  const send = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    sentAt = Date.now();
    // (still in the waiting room: only how it will be played)
    const waiting = useSprintStore.getState().status === "idle";
    if (waiting && !useSprintStore.getState().runId) return;
    roomRealtime.sendEvent("sprint", waiting ? { ...snapshot(), boards: [] } : snapshot());
    if (!waiting) saveRoomGame(code);
  };
  const schedule = () => {
    // (at once if it has been quiet)
    const wait = sentAt + THROTTLE_MS[useSprintStore.getState().kind] - Date.now();
    if (!timer) timer = setTimeout(send, Math.max(0, wait));
  };
  const unsubStore = useSprintStore.subscribe((s, prev) => {
    // (VERSUS: a host that plays moves its own lane, nobody else needs it)
    const laneMoved = s.lane !== prev.lane && s.kind === "coop";
    if (laneMoved || s.status !== prev.status || s.boards !== prev.boards || s.standings !== prev.standings || s.players !== prev.players)
      schedule();
    else if (s.lane !== prev.lane) saveRoomGame(code);
  });
  const interval = setInterval(() => {
    if (Date.now() - sentAt >= RESEND_MS[useSprintStore.getState().kind]) send();
  }, RESEND_CHECK_MS);
  const offRequest = roomRealtime.onEvent("sprint_request", send);
  const offAction = roomRealtime.onEvent("sprint_action", (payload) => {
    const m = payload as ActionMessage;
    if (!m?.action || typeof m.from !== "number") return;
    actionHandler?.(m.from, m.action);
  });
  const unsubOnline = useRoomRealtimeStore.subscribe((s, prev) => {
    // (somebody has come in, or this device's connection is back)
    if (
      Object.keys(s.online).length > Object.keys(prev.online).length ||
      (s.connection === "connected" && prev.connection !== "connected")
    )
      schedule();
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
export function startPlayerSync(
  code: string,
  /** COOPERATIVO: the host's lane has come; and every little while */
  coop: { take: (lane: Lane | null) => void; tick: () => void },
): () => void {
  const sentAt = hostClock();
  const unsubStore = useSprintStore.subscribe((s, prev) => {
    if (s.kind === "versus" && s.lane && s.lane !== prev.lane) saveRoomGame(code);
  });
  const off = roomRealtime.onEvent("sprint", (payload) => {
    const m = payload as SprintMessage;
    if (!m || typeof m.runId !== "string" || !Array.isArray(m.boards)) return;
    const now = useSprintStore.getState();
    const { lane, now: hostNow, ...run } = m;
    const at = sentAt(hostNow, Date.now());
    const fresh = m.runId !== now.runId;
    now.patch({
      ...run,
      // (the same boards: keep them, so nothing on screen starts again)
      boards: !fresh && m.boards.length === now.boards.length ? now.boards : m.boards,
      ...(fresh ? { lane: null } : {}),
    });
    if (m.kind === "coop") coop.take(lane ? receivedLane(lane, at) : null);
  });
  const ticks = setInterval(coop.tick, PHONE_TICK_MS);
  const ask = () => roomRealtime.sendEvent("sprint_request", {});
  const unsubConn = useRoomRealtimeStore.subscribe((s, prev) => {
    if (s.connection === "connected" && prev.connection !== "connected") ask();
  });
  // (back from the background: whatever happened meanwhile)
  const onVisible = () => {
    if (!document.hidden) ask();
  };
  document.addEventListener("visibilitychange", onVisible);
  ask();
  return () => {
    off();
    clearInterval(ticks);
    document.removeEventListener("visibilitychange", onVisible);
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
