/**
 * Admin, SALAS: how rooms go (admin_rooms). The played ones come with what the
 * server kept when archiving them (games.data.room, room_facts); older ones
 * only have their players and how they ended.
 */
import { median } from "./roundInsights";

export interface RoomFacts {
  /** ms waiting to start */
  wait: number;
  guests: number;
  /** Came in with the game started */
  late: number;
  /** Were out of it at the end */
  left: number;
  end: "finished" | "host" | "idle";
  /** Not finished: in a round, between rounds or in the countdown */
  at?: "game" | "lobby" | "loading";
}

export interface RoomRows {
  played: { id: number; mode: string; state: "playing" | "finished" | "abandoned"; players: number; ms?: number; room?: RoomFacts }[];
  unstarted: { mode: string; guests: number; ms: number; how: "host" | "idle" }[];
}

export interface RoomMode {
  mode: string;
  /** Made: started or not */
  made: number;
  started: number;
  finished: number;
  avgPlayers: number | null;
  medianMs: number | null;
  medianWait: number | null;
  /** Rooms where someone came in late / was gone at the end, of `known` */
  withLate: number;
  withLeft: number;
  /** Rooms with `room` (since it's kept) */
  known: number;
}

type Count = { key: string; n: number };

export interface RoomsInsights {
  total: RoomMode;
  modes: RoomMode[];
  /** Players → rooms */
  players: Count[];
  /** How the played ones ended, and where the unfinished ones were */
  ends: Count[];
  at: Count[];
  /** Never started: with nobody in, or with people waiting */
  alone: number;
  waiting: number;
}

const group = (played: RoomRows["played"], unstarted: number, mode: string): RoomMode => {
  const known = played.filter((r) => r.room);
  return {
    mode,
    made: played.length + unstarted,
    started: played.length,
    finished: played.filter((r) => r.state === "finished").length,
    avgPlayers: played.length ? played.reduce((n, r) => n + r.players, 0) / played.length : null,
    medianMs: median(played.flatMap((r) => (r.ms ? [r.ms] : []))),
    medianWait: median(known.map((r) => r.room!.wait)),
    withLate: known.filter((r) => r.room!.late > 0).length,
    withLeft: known.filter((r) => r.room!.left > 0).length,
    known: known.length,
  };
};

const count = (keys: string[]): Count[] => {
  const m = new Map<string, number>();
  for (const k of keys) m.set(k, (m.get(k) ?? 0) + 1);
  return [...m].map(([key, n]) => ({ key, n }));
};

export function computeRooms(rows: RoomRows, only?: string): RoomsInsights {
  const played = rows.played.filter((r) => !only || r.mode === only);
  const unstarted = rows.unstarted.filter((r) => !only || r.mode === only);
  const modes = [...new Set([...played, ...unstarted].map((r) => r.mode))];
  return {
    total: group(played, unstarted.length, "all"),
    modes: modes.map((m) => group(played.filter((r) => r.mode === m), unstarted.filter((r) => r.mode === m).length, m)),
    players: count(played.map((r) => String(r.players))).sort((a, b) => Number(a.key) - Number(b.key)),
    ends: count(played.flatMap((r) => (r.room ? [r.room.end] : []))).sort((a, b) => b.n - a.n),
    at: count(played.flatMap((r) => (r.room?.at ? [r.room.at] : []))).sort((a, b) => b.n - a.n),
    alone: unstarted.filter((r) => !r.guests).length,
    waiting: unstarted.filter((r) => r.guests).length,
  };
}
