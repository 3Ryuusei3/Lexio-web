/**
 * FIESTA in a room: one shared party, like BABEL rooms (../babel/room).
 *
 * - The host (the main screen) runs the party: its store is the real one and
 *   it is sent to everyone ("fiesta" broadcast) when it changes, every few
 *   seconds and when a phone asks for it ("fiesta_request").
 * - The phones only send what their player does ("fiesta_action"); the host
 *   checks it and applies it (./controller).
 * - The database only keeps how it went (./record), never to go on with it:
 *   if the host leaves, the party ends.
 */
import useFiestaStore, { INITIAL_FIESTA, type FiestaRunState } from "../../store/useFiestaStore";
import useGameStore from "../../store/useGameStore";
import { pickLeader } from "../../realtime/roomLeader";
import { roomRealtime, useRoomRealtimeStore } from "../../realtime/roomRealtime";
import { loadRun, saveRun } from "../../realtime/hostRun";
import { hostClock } from "../../realtime/hostClock";
import { createOutbox, momentOf, takeActions, type Acks, type ActionMessage } from "./outbox";
import type { FiestaAction } from "./types";
import { hostPlaysNow } from "../../hooks/useHostPlays";
import { shareUnchanged } from "./share";

const RESEND_MS = 3000;
/** At most about 7 sends a second (each one is the whole party) */
const THROTTLE_MS = 150;
/** Saving for a reload: not on every send (it writes the whole party) */
const SAVE_MS = 2000;

export type { ActionMessage } from "./outbox";

/** As sent: the deadline as time left (clocks differ between devices) */
type PartyMessage = Omit<FiestaRunState, "deadline" | "track"> & {
  /** Only in what is kept for a reload */
  track?: FiestaRunState["track"];
  msLeft: number;
  /** The host's clock when it was sent (missing: an older app) */
  now?: number;
  /** What it has got from each phone (missing: an older app) */
  acks?: Acks;
};

const runKeys = (Object.keys(INITIAL_FIESTA) as (keyof FiestaRunState)[]).filter(
  (k) => k !== "deadline",
);

/** Host: the last action done of each phone */
let acks: Acks = {};

const snapshot = (): PartyMessage => {
  const s = useFiestaStore.getState();
  const run = Object.fromEntries(runKeys.map((k) => [k, s[k]])) as Omit<FiestaRunState, "deadline">;
  const now = Date.now();
  // (below zero too: the phones' deadline stays put once it's over)
  return { ...run, msLeft: s.deadline - now, now, acks };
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

/** Who has the remote: in the waiting room, the one picked or the first in */
export function fiestaCaptain(
  s: Pick<FiestaRunState, "phase" | "captain" | "captainPick">,
  players: { id: number; role: string }[],
): number | null {
  if (s.phase !== "idle") return s.captain;
  const eligible = players.filter((p) => p.role === "player" || hostPlaysNow());
  return eligible.some((p) => p.id === s.captainPick) ? s.captainPick : (eligible[0]?.id ?? null);
}

/** Host, before the party (its engine isn't there yet): the phone that has
 *  the remote gives it to someone else. True when it was that */
function passedWhileWaiting(from: number, action: FiestaAction): boolean {
  const s = useFiestaStore.getState();
  if (action.type !== "passCaptain" || s.phase !== "idle") return false;
  const { players } = useRoomRealtimeStore.getState();
  if (from === fiestaCaptain(s, players) && players.some((p) => p.id === action.to)) {
    s.patch({ captainPick: action.to });
    pickLeader(action.to);
  }
  return true;
}

const savedKey = (code: string) => `lexio-fiesta:${code}`;

/** Host after a reload: the party of this room as it was (realtime/hostRun) */
export function restoreHostParty(code: string) {
  try {
    const raw = loadRun(savedKey(code));
    if (!raw || useFiestaStore.getState().phase !== "idle") return;
    const { msLeft, acks: got, ...run } = JSON.parse(raw) as PartyMessage;
    delete run.now;
    if (run.phase === "idle") return;
    acks = got ?? {};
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
    // (the times are the main screen's own)
    const { track: _track, ...sent } = party;
    void _track;
    roomRealtime.sendEvent("fiesta", sent);
    // Kept for a reload of the main screen: every few seconds, and at once
    // when the phase changes
    const now = Date.now();
    if (now - savedAt < SAVE_MS && party.phase === savedPhase) return;
    savedAt = now;
    savedPhase = party.phase;
    saveRun(savedKey(code), JSON.stringify(party));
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
    // (not ready yet, reloading: the phone sends it again)
    if (!actionHandler && useFiestaStore.getState().phase !== "idle") return;
    acks = takeActions(
      acks,
      m,
      () => momentOf(useFiestaStore.getState()),
      (action) => {
        if (!passedWhileWaiting(m.from, action)) actionHandler?.(m.from, action);
      },
    );
    // (it hears it was got, even if nothing changed)
    schedule();
  });
  const unsubOnline = useRoomRealtimeStore.subscribe((s, prev) => {
    if (Object.keys(s.online).length > Object.keys(prev.online).length) schedule();
  });
  send();
  return () => {
    acks = {};
    if (timer) clearTimeout(timer);
    clearInterval(interval);
    unsubStore();
    offRequest();
    offAction();
    unsubOnline();
  };
}

/** Phone: what its player does, sent until the host has it */
const outbox = createOutbox(myPlayerId, (m) => roomRealtime.sendEvent("fiesta_action", m));

/** Phone: keeps its copy of the party up to date */
export function startPlayerSync(): () => void {
  const sentAt = hostClock();
  const off = roomRealtime.onEvent("fiesta", (payload) => {
    const m = payload as PartyMessage;
    if (!m || typeof m.phase !== "string") return;
    const { msLeft, now: hostNow, acks: got, ...run } = m;
    const at = sentAt(hostNow, Date.now());
    outbox.heard(got);
    const now = useFiestaStore.getState();
    const shared = Object.fromEntries(
      Object.entries(run).map(([k, v]) => [k, shareUnchanged(now[k as keyof typeof now], v)]),
    ) as typeof run;
    useFiestaStore.getState().patch({ ...shared, deadline: at + (msLeft ?? 0) });
  });
  const ask = () => roomRealtime.sendEvent("fiesta_request", {});
  const unsubConn = useRoomRealtimeStore.subscribe((s, prev) => {
    if (s.connection !== "connected" || prev.connection === "connected") return;
    ask();
    outbox.flush();
  });
  // (back from the background: whatever happened meanwhile)
  const onVisible = () => {
    if (!document.hidden) ask();
  };
  document.addEventListener("visibilitychange", onVisible);
  ask();
  return () => {
    off();
    unsubConn();
    document.removeEventListener("visibilitychange", onVisible);
    outbox.clear();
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
  // (a reaction that gets lost, gets lost)
  if (action.type === "react") roomRealtime.sendEvent("fiesta_action", { from, action } satisfies ActionMessage);
  else outbox.push(action, action.type === "passCaptain" ? null : momentOf(useFiestaStore.getState()));
}

/** The remote goes to this player: from the main screen or from the phone
 *  that has it, in the waiting room too */
export function passFiestaCaptain(to: number) {
  if (!isFiestaHost()) return sendFiestaAction({ type: "passCaptain", to });
  const s = useFiestaStore.getState();
  if (s.phase === "idle") {
    s.patch({ captainPick: to });
    pickLeader(to);
  }
  // (the party's engine isn't in the app's first download)
  else void import("./controller").then((c) => c.giveCaptainFiesta(to));
}
