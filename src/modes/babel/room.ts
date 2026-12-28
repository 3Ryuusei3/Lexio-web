/**
 * BABEL in a room: one shared run.
 *
 * - The host's run (useBabelStore) is the real one. It is sent to everyone
 *   ("babel" broadcast) whenever it changes, every few seconds and when a
 *   phone asks for it ("babel_request"); the phones keep a copy.
 * - The phones don't change the run: they ask the host ("babel_action"):
 *   vote a card, and the captain's powers (congelar, subir), shop and
 *   "continue". The host checks who sent it and does it.
 * - Nothing of this is stored in the database: if the host leaves, the run
 *   ends (like the room's game).
 */
import useBabelStore, {
  INITIAL_RUN,
  type BabelRunState,
  type EventOption,
} from "../../store/useBabelStore";
import useGameStore from "../../store/useGameStore";
import { roomRealtime, useRoomRealtimeStore } from "../../realtime/roomRealtime";
import { loadRun, saveRun } from "../../realtime/hostRun";
import { hostClock } from "../../realtime/hostClock";
import { endRoundOnPhone } from "../../realtime/roundEnd";

/** Card vote: it closes when everyone voted; after this the captain (or
 *  the host) can close it with the votes there are (no countdown shown) */
export const VOTE_MS = 20000;
const RESEND_MS = 3000;
const THROTTLE_MS = 120;

export type BabelAction =
  | { type: "vote"; cardId: string }
  /** The captain (or the host) makes someone else captain */
  | { type: "captain"; id: number }
  | { type: "closeVote" }
  /** Amuleto: the choice's cards drawn again (once a choice) */
  | { type: "rerollChoice" }
  | { type: "shopVote"; key: string | null }
  | { type: "freeze" }
  | { type: "reveal" }
  | { type: "closeReveal"; n: number }
  /** A strategy card's choice for the next floor (null: none) */
  | { type: "plan"; cardId: string; pick: string | null }
  /** The strategy screen: done (false: back to it, to change something) */
  | { type: "planDone"; value: boolean }
  /** The boss's / elite's screen: back to the one before it */
  | { type: "introBack" }
  | { type: "cancelPick" }
  | { type: "climb" }
  | { type: "wrong" }
  /** A wrapped letter: one layer off, for the whole room */
  | { type: "unwrap"; word: string; index: number }
  | { type: "recover"; word: string }
  | { type: "continue"; force?: boolean }
  | { type: "eventVote"; option: string | null }
  /** The event's vote closed by the captain (or the host) */
  | { type: "closeEventVote" }
  /** The event's games: start; the rules of one read; my answer to it; on to
   *  the next one (or the rewards). An older app: don't wait for the rest */
  | { type: "trialStart" }
  | { type: "trialReady"; at: number }
  | { type: "trialAnswer"; at: number; right: boolean }
  | { type: "trialClose" }
  | { type: "trialNext" }
  /** (an older app, or its host: the five on its own, and how many right) */
  | { type: "trialDone"; hits: number }
  | { type: "ready"; value: boolean }
  | { type: "event"; option: EventOption }
  | { type: "buy"; key: string }
  | { type: "reroll" }
  | { type: "leaveShop" }
  | { type: "pick"; cardId: string }
  | { type: "chooseBoss"; bossId: string }
  | { type: "path"; elite: boolean }
  | { type: "pathVote"; elite: boolean | null };

interface ActionMessage {
  from: number;
  action: BabelAction;
}

/** Run as sent: the deadline as time left (clocks differ) */
type RunMessage = BabelRunState & {
  voteMsLeft: number;
  /** The host's clock when it was sent (missing: an older app) */
  now?: number;
};

/** The run's moments (the clock stopped, a LEXIO step, the combo, Crescendo,
 *  a game of the event starting) come in the host's time: in this device's (`gap`: how far apart) */
export function inLocalTime(run: BabelRunState, gap: number): BabelRunState {
  const local = (at: number) => (at > 0 ? at + gap : at);
  const { lexio, eventTrial: trial } = run;
  return {
    ...run,
    ...(trial?.goAt !== undefined
      ? { eventTrial: { ...trial, goAt: local(trial.goAt), startsAt: trial.startsAt && local(trial.startsAt) } }
      : {}),
    frozenUntil: local(run.frozenUntil),
    crescendoAt: local(run.crescendoAt),
    lexio: lexio && {
      ...lexio,
      lastWordAt: lexio.lastWordAt === null ? null : local(lexio.lastWordAt),
      // (`since` only tells one step from the next)
      mode: lexio.mode && { ...lexio.mode, until: local(lexio.mode.until) },
    },
  };
}

const runKeys = Object.keys(INITIAL_RUN) as (keyof BabelRunState)[];

const snapshot = (): RunMessage => {
  const s = useBabelStore.getState();
  const run = Object.fromEntries(
    runKeys.map((k) => [k, s[k]]),
  ) as unknown as BabelRunState;
  const now = Date.now();
  return { ...run, voteMsLeft: Math.max(0, s.voteEndsAt - now), now };
};

export const isRoomRun = () => {
  const g = useGameStore.getState();
  return g.players === "multi" && g.gameMode === "babel";
};
export const isRoomHost = () => useGameStore.getState().role === "host";
export const myPlayerId = () => useGameStore.getState().playerId;

/** This device can use the cards' powers */
export const amCaptain = () => {
  const { captainId } = useBabelStore.getState();
  return captainId !== null && captainId === myPlayerId();
};

/** Captain's things that the host (main screen) can do too: shop, continue */
export const canSteer = () => isRoomHost() || amCaptain();

// ── Host ──────────────────────────────────────────────────────────────────

/** Host: what to do with each action (set by the controller, which knows
 *  the rules); returns nothing, it just changes the run */
let actionHandler: ((from: number, action: BabelAction) => void) | null = null;
export const setBabelActionHandler = (
  h: ((from: number, action: BabelAction) => void) | null,
) => {
  actionHandler = h;
};

const savedKey = (code: string) => `lexio-babel-run:${code}`;

/** Host after a reload: the run of this room as it was (realtime/hostRun) */
export function restoreHostRun(code: string) {
  try {
    const raw = loadRun(savedKey(code));
    if (!raw || useBabelStore.getState().multi) return;
    const { voteMsLeft, ...run } = JSON.parse(raw) as RunMessage;
    delete run.now;
    useBabelStore.getState().patch({
      ...run,
      voteEndsAt: Date.now() + (voteMsLeft ?? 0),
    });
  } catch {
    /* nothing saved, or storage not available */
  }
}

/** Host: sends the run to everyone while the room is open */
export function startHostSync(code: string): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const send = () => {
    timer = null;
    const run = snapshot();
    roomRealtime.sendEvent("babel", run);
    saveRun(savedKey(code), JSON.stringify(run));
  };
  const schedule = () => {
    if (!timer) timer = setTimeout(send, THROTTLE_MS);
  };
  const unsubStore = useBabelStore.subscribe(schedule);
  const interval = setInterval(send, RESEND_MS);
  const offRequest = roomRealtime.onEvent("babel_request", send);
  const offAction = roomRealtime.onEvent("babel_action", (payload) => {
    const m = payload as ActionMessage;
    if (!m?.action || typeof m.from !== "number") return;
    actionHandler?.(m.from, m.action);
  });
  // Someone (re)connected: send it at once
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

// ── Players ───────────────────────────────────────────────────────────────

/** Player: keeps its copy of the run up to date */
/** The floor is over: the run moves from "floor" to one of these */
const AFTER_FLOOR = ["score", "summary", "choice", "life", "finished"];

export function startPlayerSync(): () => void {
  let lastPhase: string | null = null;
  const sentAt = hostClock();
  const off = roomRealtime.onEvent("babel", (payload) => {
    const m = payload as RunMessage;
    if (!m || typeof m.floor !== "number") return;
    const { voteMsLeft, now: hostNow, ...sent } = m;
    const at = sentAt(hostNow, Date.now());
    const run = hostNow === undefined ? sent : inLocalTime(sent, at - hostNow);
    // The host ended the floor: off the board now (not when the room's
    // state comes, seconds later sometimes)
    const ended = lastPhase === "floor" && AFTER_FLOOR.includes(run.phase);
    lastPhase = run.phase;
    useBabelStore.getState().patch({
      ...run,
      voteEndsAt: at + (voteMsLeft ?? 0),
    });
    // The floor's rules (goal…) come from the level
    const game = useGameStore.getState();
    if (game.level !== run.floor) game.setLevel(run.floor);
    if (ended) endRoundOnPhone(run.finished || run.phase === "finished" ? "lost" : "lobby");
  });
  const ask = () => roomRealtime.sendEvent("babel_request", {});
  // Ask as soon as connected (and again if nothing came)
  const unsubConn = useRoomRealtimeStore.subscribe((s, prev) => {
    if (s.connection === "connected" && prev.connection !== "connected") ask();
  });
  ask();
  return () => {
    off();
    unsubConn();
  };
}

/** Anyone: an action on the shared run (the host does it at once) */
export function sendBabelAction(action: BabelAction) {
  const from = myPlayerId();
  if (from === null) return;
  if (isRoomHost()) {
    actionHandler?.(from, action);
    return;
  }
  roomRealtime.sendEvent("babel_action", { from, action } satisfies ActionMessage);
}
