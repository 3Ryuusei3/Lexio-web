/**
 * What a phone's player does, until the host says it got it.
 *
 * A broadcast can get lost (a weak connection, the phone coming back from
 * the background): each action waits here with a number, everything waiting
 * is sent again every little while, and the host does each one once, in
 * order (Inbox), answering with the last number it has seen of each phone.
 */
import type { FiestaAction } from "./types";
import type { FiestaRunState } from "../../store/useFiestaStore";

/** Not heard back in this long: sent again */
export const RETRY_MS = 700;
/** Older than this, it doesn't matter any more */
const GIVE_UP_MS = 20000;
const MAX_WAITING = 20;

export interface QueuedAction {
  id: number;
  /** The moment of the party it was for (null: any) */
  key: string | null;
  action: FiestaAction;
}
export interface ActionMessage {
  from: number;
  /** The newest one (all an older main screen reads) */
  action: FiestaAction;
  /** This phone's page: its numbers start again with a reload */
  sid?: string;
  queue?: QueuedAction[];
}
/** The last number seen of each player's phone */
export type Acks = Record<number, { sid: string; n: number }>;

type Moment = Pick<FiestaRunState, "index" | "roundNo" | "practice" | "phase">;
/** An answer that comes late must not land on the next round, nor a
 *  «continue» skip a screen */
export const momentOf = (s: Moment) => `${s.index}:${s.roundNo}:${s.practice ? 1 : 0}:${s.phase}`;

export function createOutbox(from: () => number | null, send: (m: ActionMessage) => void) {
  const sid = Math.random().toString(36).slice(2, 10);
  let last = 0;
  let waiting: (QueuedAction & { at: number })[] = [];
  let timer: ReturnType<typeof setInterval> | null = null;
  /** The host tells what it got (an older one doesn't: nothing to wait for) */
  let answers = false;

  const stop = () => {
    if (timer) clearInterval(timer);
    timer = null;
  };
  const flush = () => {
    const id = from();
    waiting = waiting.filter((q) => Date.now() - q.at < GIVE_UP_MS).slice(-MAX_WAITING);
    if (id === null || !waiting.length) return stop();
    const queue = waiting.map(({ id, key, action }) => ({ id, key, action }));
    send({ from: id, action: queue[queue.length - 1].action, sid, queue });
    if (!answers) {
      waiting = [];
      stop();
    } else timer ??= setInterval(flush, RETRY_MS);
  };
  return {
    push(action: FiestaAction, key: string | null) {
      waiting.push({ id: ++last, key, action, at: Date.now() });
      // (counting from this one: the others have just gone with it)
      stop();
      flush();
    },
    /** The host's news: whatever it has already is done */
    heard(acks: Acks | undefined) {
      answers = !!acks;
      const id = from();
      const mine = id === null ? undefined : acks?.[id];
      if (mine?.sid !== sid) return;
      waiting = waiting.filter((q) => q.id > mine.n);
      if (!waiting.length) stop();
    },
    flush,
    clear() {
      waiting = [];
      stop();
    },
  };
}

/** Host: does what's new in a phone's message, in order (`moment`: read
 *  again before each one, they move the party on). The acks as they stay */
export function takeActions(
  acks: Acks,
  m: ActionMessage,
  moment: () => string,
  run: (action: FiestaAction) => void,
): Acks {
  if (!m.sid || !Array.isArray(m.queue)) {
    // (an older app: sent once)
    run(m.action);
    return acks;
  }
  let n = acks[m.from]?.sid === m.sid ? acks[m.from].n : 0;
  for (const q of m.queue) {
    if (q.id <= n) continue;
    n = q.id;
    if (q.key === null || q.key === moment()) run(q.action);
  }
  return { ...acks, [m.from]: { sid: m.sid, n } };
}
