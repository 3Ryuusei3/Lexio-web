/**
 * INFINITO arcade in a room: one shared run, like BABEL's (see
 * ../babel/room).
 *
 * - The host's run (useArcadeStore) is the real one: it plays the rounds
 *   with everyone's words and settles them. It sends it to everyone
 *   ("arcade") when it changes, every few seconds and when a phone asks
 *   ("arcade_request"), with the level, its time and challenges, so the
 *   screens between rounds and the HUD are the same on every device.
 * - During a round it sends the LEXIO bar as it goes ("arcade_round"): the
 *   room charges one bar, a bigger one the more players there are.
 * - A phone's word that isn't on the board goes to the host
 *   ("arcade_action"), which takes the seconds (CRISTAL) for everyone.
 * - Nothing of this is stored in the database: a reload of the host keeps
 *   it in this tab (sessionStorage).
 */
import useArcadeStore, { type ArcadeLive } from "../../store/useArcadeStore";
import useGameStore from "../../store/useGameStore";
import { roomRealtime, useRoomRealtimeStore } from "../../realtime/roomRealtime";
import { endRoundOnPhone } from "../../realtime/roundEnd";
import type Mechanics from "../../types/Mechanics";
import { hostClock } from "../../realtime/hostClock";
import type { LexioRun } from "../../hooks/useArcadeRound";
import type { ArcadeRun, RoundOutcome } from "./run";

const RESEND_MS = 3000;
const THROTTLE_MS = 120;
const LIVE_THROTTLE_MS = 80;

export type ArcadeAction = { type: "wrong" };

interface ActionMessage {
  from: number;
  action: ArcadeAction;
}

/** The run as sent (times as "how long ago" / "how long left": clocks differ) */
interface RunMessage {
  run: ArcadeRun;
  last: RoundOutcome | null;
  lastId: number;
  startedAgoMs: number;
  level: number;
  gameTime: number;
  mechanics: Mechanics;
  perfects: number;
  rounds: number;
  /** Letters of the next board (not the word: the antesala says how many) */
  letters: number;
  /** The welcome before level 1 is up (the host starts from it) */
  welcome?: boolean;
}

type LiveMessage = Omit<ArcadeLive, "mode"> & {
  mode:
    | (Pick<LexioRun, "multiplier" | "super" | "tier" | "since" | "sign" | "ext"> & { msLeft: number })
    | null;
  /** The host's clock when it was sent (missing: an older app) */
  now?: number;
};

const snapshot = (): RunMessage => {
  const a = useArcadeStore.getState();
  const g = useGameStore.getState();
  return {
    run: a.run,
    last: a.last,
    lastId: a.lastId,
    startedAgoMs: Math.max(0, Date.now() - a.startedAt),
    level: g.level,
    gameTime: g.gameTime,
    mechanics: g.gameMechanics,
    perfects: g.numberOfPerfectRounds,
    rounds: g.numberOfRounds,
    letters: g.randomWord.length,
    welcome: a.welcome,
  };
};

/** What changes the message (not the time since the start) */
const keyOf = (m: RunMessage) => JSON.stringify({ ...m, startedAgoMs: 0 });

const liveMessage = (live: ArcadeLive): LiveMessage => {
  const now = Date.now();
  if (!live.mode) return { ...live, mode: null, now };
  // (`since` only tells one step from the next: its big sign and the clock
  // that stops meanwhile, on every phone)
  const { until, ...mode } = live.mode;
  return { ...live, mode: { ...mode, msLeft: Math.max(0, until - now) }, now };
};

export const isArcadeRoom = () => {
  const g = useGameStore.getState();
  return g.players === "multi" && g.gameMode === "arcade";
};

// ── Host ──────────────────────────────────────────────────────────────────

/** Host: what to do with the phones' actions (set by the round) */
let actionHandler: ((from: number, action: ArcadeAction) => void) | null = null;
export const setArcadeActionHandler = (
  h: ((from: number, action: ArcadeAction) => void) | null,
) => {
  actionHandler = h;
};

const savedKey = (code: string) => `lexio-arcade-run:${code}`;

/** Host after a reload: the run of this room as it was (this tab only) */
export function restoreHostRun(code: string) {
  try {
    const raw = sessionStorage.getItem(savedKey(code));
    if (!raw) return;
    const a = useArcadeStore.getState();
    // (only over a fresh run: never over a game being played)
    if (a.lastId > 0 || a.run.score > 0) return;
    const m = JSON.parse(raw) as RunMessage;
    useArcadeStore.setState({
      run: m.run,
      last: m.last,
      lastId: m.lastId,
      startedAt: Date.now() - m.startedAgoMs,
    });
  } catch {
    /* nothing saved, or storage not available */
  }
}

/** Host: sends the run (and the round's bar) to everyone while the room is open */
export function startHostSync(code: string): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let sentKey = "";
  const send = (force: boolean) => {
    timer = null;
    const m = snapshot();
    const key = keyOf(m);
    if (!force && key === sentKey) return;
    sentKey = key;
    roomRealtime.sendEvent("arcade", m);
    try {
      sessionStorage.setItem(savedKey(code), JSON.stringify(m));
    } catch {
      /* storage full or blocked: only a reload would lose the run */
    }
  };
  const schedule = () => {
    if (!timer) timer = setTimeout(() => send(false), THROTTLE_MS);
  };

  // The round's bar: as soon as it changes (a little throttled)
  let liveTimer: ReturnType<typeof setTimeout> | null = null;
  const sendLive = () => {
    liveTimer = null;
    const { live } = useArcadeStore.getState();
    if (live) roomRealtime.sendEvent("arcade_round", liveMessage(live));
  };
  const scheduleLive = () => {
    if (!liveTimer) liveTimer = setTimeout(sendLive, LIVE_THROTTLE_MS);
  };

  const unsubArcade = useArcadeStore.subscribe((s, prev) => {
    if (s.live !== prev.live) scheduleLive();
    if (s.run !== prev.run || s.lastId !== prev.lastId || s.welcome !== prev.welcome) schedule();
  });
  const unsubGame = useGameStore.subscribe((s, prev) => {
    if (
      s.level !== prev.level ||
      s.gameTime !== prev.gameTime ||
      s.gameMechanics !== prev.gameMechanics ||
      s.numberOfPerfectRounds !== prev.numberOfPerfectRounds ||
      s.randomWord !== prev.randomWord
    )
      schedule();
  });
  const interval = setInterval(() => {
    send(true);
    // (only while a round is on)
    if (useGameStore.getState().mode === "game") sendLive();
  }, RESEND_MS);
  const offRequest = roomRealtime.onEvent("arcade_request", () => {
    send(true);
    sendLive();
  });
  const offAction = roomRealtime.onEvent("arcade_action", (payload) => {
    const m = payload as ActionMessage;
    if (!m?.action || typeof m.from !== "number") return;
    actionHandler?.(m.from, m.action);
  });
  // Someone (re)connected: send it at once
  const unsubOnline = useRoomRealtimeStore.subscribe((s, prev) => {
    if (Object.keys(s.online).length > Object.keys(prev.online).length) {
      send(true);
      sendLive();
    }
  });
  send(true);
  return () => {
    if (timer) clearTimeout(timer);
    if (liveTimer) clearTimeout(liveTimer);
    clearInterval(interval);
    unsubArcade();
    unsubGame();
    offRequest();
    offAction();
    unsubOnline();
  };
}

// ── Players ───────────────────────────────────────────────────────────────

/** Player: keeps its copy of the run (and the round's bar) up to date */
export function startPlayerSync(): () => void {
  let runKey = "";
  // (the first message only says where the game is)
  let known = false;
  const offRun = roomRealtime.onEvent("arcade", (payload) => {
    const m = payload as RunMessage;
    if (!m?.run || typeof m.level !== "number") return;
    const a = useArcadeStore.getState();
    const patch: Partial<ReturnType<typeof useArcadeStore.getState>> = {};
    const key = JSON.stringify(m.run);
    if (key !== runKey) {
      runKey = key;
      patch.run = m.run;
    }
    // (a new object only for a new round: the screens restart with it)
    const settled = known && m.lastId > a.lastId;
    known = true;
    if (m.lastId !== a.lastId) {
      patch.last = m.last;
      patch.lastId = m.lastId;
    }
    if (m.letters !== a.roomLetters) patch.roomLetters = m.letters;
    if (!!m.welcome !== a.welcome) patch.welcome = !!m.welcome;
    const startedAt = Date.now() - m.startedAgoMs;
    if (Math.abs(startedAt - a.startedAt) > 2000) patch.startedAt = startedAt;
    if (Object.keys(patch).length) useArcadeStore.setState(patch);

    // The level, its time and challenges (the screens between rounds; in a
    // round the goal comes from the board's level)
    const g = useGameStore.getState();
    const gp: Partial<ReturnType<typeof useGameStore.getState>> = {};
    if (g.level !== m.level) gp.level = m.level;
    if (g.gameTime !== m.gameTime) gp.gameTime = m.gameTime;
    if (JSON.stringify(g.gameMechanics) !== JSON.stringify(m.mechanics)) gp.gameMechanics = m.mechanics;
    if (g.totalPoints !== m.run.score) gp.totalPoints = m.run.score;
    if (g.numberOfPerfectRounds !== m.perfects) gp.numberOfPerfectRounds = m.perfects;
    if (g.numberOfRounds !== m.rounds) gp.numberOfRounds = m.rounds;
    if (Object.keys(gp).length) useGameStore.setState(gp);
    // The host settled the round: off the board now (not when the room's
    // state comes, seconds later sometimes)
    if (settled) endRoundOnPhone(m.last?.gameOver ? "lost" : "lobby");
  });
  const sentAt = hostClock();
  const offLive = roomRealtime.onEvent("arcade_round", (payload) => {
    if (typeof (payload as LiveMessage | null)?.round_id !== "number") return;
    const { now: hostNow, mode: sent, ...m } = payload as LiveMessage;
    const at = sentAt(hostNow, Date.now());
    let mode: LexioRun | null = null;
    if (sent) {
      const { msLeft, ...rest } = sent;
      mode = { ...rest, until: at + msLeft };
    }
    useArcadeStore.setState({
      live: {
        ...m,
        mode,
      },
    });
  });
  const ask = () => roomRealtime.sendEvent("arcade_request", {});
  // Ask as soon as connected (and again if nothing came)
  const unsubConn = useRoomRealtimeStore.subscribe((s, prev) => {
    if (s.connection === "connected" && prev.connection !== "connected") ask();
  });
  ask();
  return () => {
    offRun();
    offLive();
    unsubConn();
  };
}

/** A phone: an action on the round (the host does it at once) */
export function sendArcadeAction(action: ArcadeAction) {
  const g = useGameStore.getState();
  const from = g.playerId;
  if (from === null) return;
  if (g.role === "host") {
    actionHandler?.(from, action);
    return;
  }
  roomRealtime.sendEvent("arcade_action", { from, action } satisfies ActionMessage);
}
