/**
 * FIESTA in a room: one shared party, like BABEL rooms (../babel/room).
 *
 * - The host (the main screen) runs the party: its store is the real one and
 *   it is sent to everyone ("fiesta" broadcast) when it changes, every few
 *   seconds and when a phone asks for it ("fiesta_request").
 * - The phones only send what their player does ("fiesta_action"); the host
 *   checks it and applies it (./controller).
 * - Nothing is stored in the database: if the host leaves, the party ends.
 */
import useFiestaStore, { INITIAL_FIESTA, type FiestaRunState } from "../../store/useFiestaStore";
import useGameStore from "../../store/useGameStore";
import { roomRealtime, useRoomRealtimeStore } from "../../realtime/roomRealtime";
import type { FiestaAction } from "./types";
import { shareUnchanged } from "./share";

const RESEND_MS = 3000;
/** At most about 7 sends a second (each one is the whole party) */
const THROTTLE_MS = 150;
/** Saving for a reload: not on every send (it writes the whole party) */
const SAVE_MS = 2000;

export interface ActionMessage {
  from: number;
  action: FiestaAction;
}

/** As sent: the deadline as time left (clocks differ between devices) */
type PartyMessage = Omit<FiestaRunState, "deadline"> & { msLeft: number };

const runKeys = (Object.keys(INITIAL_FIESTA) as (keyof FiestaRunState)[]).filter(
  (k) => k !== "deadline",
);

const snapshot = (): PartyMessage => {
  const s = useFiestaStore.getState();
  const run = Object.fromEntries(runKeys.map((k) => [k, s[k]])) as Omit<FiestaRunState, "deadline">;
  return { ...run, msLeft: Math.max(0, s.deadline - Date.now()) };
};

export const isFiestaHost = () => useGameStore.getState().role === "host";
export const myPlayerId = () => useGameStore.getState().playerId;

let actionHandler: ((from: number, action: FiestaAction) => void) | null = null;
export const setFiestaActionHandler = (h: typeof actionHandler) => {
  actionHandler = h;
};

/** Dev lab (/fiesta-lab): phones send their actions here instead of the
 *  room's channel; the lab's bots act through labDispatch */
let labSink: ((m: ActionMessage) => void) | null = null;
export const setLabActionSink = (sink: typeof labSink) => {
  labSink = sink;
};
export const labDispatch = (from: number, action: FiestaAction) => actionHandler?.(from, action);

const savedKey = (code: string) => `lexio-fiesta:${code}`;

/** Host after a reload: the party of this room as it was (this tab only) */
export function restoreHostParty(code: string) {
  try {
    const raw = sessionStorage.getItem(savedKey(code));
    if (!raw || useFiestaStore.getState().phase !== "idle") return;
    const { msLeft, ...run } = JSON.parse(raw) as PartyMessage;
    if (run.phase === "idle") return;
    useFiestaStore.getState().patch({ ...run, deadline: Date.now() + (msLeft ?? 0) });
  } catch {
    /* nothing saved, or storage not available */
  }
}

/** Host: sends the party to everyone while the room is open */
export function startHostSync(code: string): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let savedAt = 0;
  let savedPhase = "";
  const send = () => {
    timer = null;
    const party = snapshot();
    roomRealtime.sendEvent("fiesta", party);
    // Kept for a reload of the main screen: every few seconds, and at once
    // when the phase changes
    const now = Date.now();
    if (now - savedAt < SAVE_MS && party.phase === savedPhase) return;
    savedAt = now;
    savedPhase = party.phase;
    try {
      sessionStorage.setItem(savedKey(code), JSON.stringify(party));
    } catch {
      /* storage full or blocked: only a reload would lose the party */
    }
  };
  const schedule = () => {
    if (!timer) timer = setTimeout(send, THROTTLE_MS);
  };
  const unsubStore = useFiestaStore.subscribe(schedule);
  const interval = setInterval(send, RESEND_MS);
  const offRequest = roomRealtime.onEvent("fiesta_request", send);
  const offAction = roomRealtime.onEvent("fiesta_action", (payload) => {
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

/** Phone: keeps its copy of the party up to date */
export function startPlayerSync(): () => void {
  const off = roomRealtime.onEvent("fiesta", (payload) => {
    const m = payload as PartyMessage;
    if (!m || typeof m.phase !== "string") return;
    const { msLeft, ...run } = m;
    const now = useFiestaStore.getState();
    const shared = Object.fromEntries(
      Object.entries(run).map(([k, v]) => [k, shareUnchanged(now[k as keyof typeof now], v)]),
    ) as typeof run;
    useFiestaStore.getState().patch({ ...shared, deadline: Date.now() + (msLeft ?? 0) });
  });
  const ask = () => roomRealtime.sendEvent("fiesta_request", {});
  const unsubConn = useRoomRealtimeStore.subscribe((s, prev) => {
    if (s.connection === "connected" && prev.connection !== "connected") ask();
  });
  ask();
  return () => {
    off();
    unsubConn();
  };
}

/** Anyone: what this player does (the host applies it at once) */
export function sendFiestaAction(action: FiestaAction) {
  const from = myPlayerId();
  if (from === null) return;
  if (labSink) {
    labSink({ from, action });
    return;
  }
  if (isFiestaHost()) {
    actionHandler?.(from, action);
    return;
  }
  roomRealtime.sendEvent("fiesta_action", { from, action } satisfies ActionMessage);
}
