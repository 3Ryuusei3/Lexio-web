/**
 * What a FIESTA leaves in the history (games.data.fiesta): how it was set up,
 * and each of its games with its time, points, hits and misses. The admin
 * page works its numbers out of it (domain/fiestaInsights) and the player's
 * history, who won each game (domain/fiestaHistory).
 *
 * The times are counted by the main screen as the party goes (`track` in the
 * store: kept for a reload, not sent to the phones).
 */
import type { FiestaRunState } from "../../store/useFiestaStore";
import type { FiestaGameId, FiestaPhase } from "./types";

/** ms on the rules, playing (its rounds and their results) and practising */
export type GameTimes = [rules: number, play: number, practice: number];

export interface FiestaTrack {
  /** The party's time so far (ms) */
  ms: number;
  /** Counted up to here (the main screen's clock) */
  upTo: number;
  now: GameTimes;
  /** One per game played, as in `history` */
  games: GameTimes[];
  /** Games turned down from their rules (once each time) */
  off: FiestaGameId[];
}

const NONE: GameTimes = [0, 0, 0];
export const startTrack = (now: number): FiestaTrack => ({ ms: 0, upTo: now, now: [...NONE], games: [], off: [] });

/** Where the time on a screen goes (the roulette and the points, only to the
 *  party's) */
const slotOf = (phase: FiestaPhase, practice: boolean) =>
  phase === "explain" ? 0 : phase === "order" || phase === "play" || phase === "result" ? (practice ? 2 : 1) : null;

/** The party goes from one state to the next: the time since the last one is
 *  counted, and the games that end or are turned down */
export function stepTrack(prev: FiestaRunState, next: FiestaRunState, now: number): FiestaTrack {
  const t = prev.track ?? startTrack(now);
  const passed = Math.max(0, now - t.upTo);
  const times: GameTimes = [...t.now];
  const slot = slotOf(prev.phase, prev.practice);
  if (slot !== null) times[slot] += passed;
  const base = { ...t, ms: t.ms + passed, upTo: now };
  if (next.history.length > prev.history.length) return { ...base, now: [...NONE], games: [...t.games, times] };
  if (prev.phase === "explain" && next.phase === "roulette" && prev.game) {
    return { ...base, now: [...NONE], off: [...t.off, prev.game] };
  }
  return { ...base, now: times };
}

type Numbers = Record<string, number>;

export interface FiestaRecordGame {
  g: string;
  /** "juntos" / "todos" */
  t: string;
  /** Points of each player (by their id in the room) */
  p: Numbers;
  /** Rounds played, and the ones the team made / somebody got right */
  r?: number;
  ok?: number;
  /** Together: full / half / none, and each one's bonus */
  lv?: string;
  b?: number;
  hits?: Numbers;
  miss?: Numbers;
  /** Quickest right answer of each one (ms) */
  fast?: Numbers;
  /** The group's points: [base, speed, the rest] */
  parts?: number[];
  mod?: string;
  /** [rules, play, practice] ms */
  ms?: GameTimes;
}

export interface FiestaRecord {
  /** 2: with times, hits and misses (none: only list, count, ids and points) */
  v?: number;
  list?: string;
  count?: number;
  /** How the games were chosen: reel / hand */
  choose?: string;
  /** Most players it took */
  max?: number;
  ids?: number[];
  games?: FiestaRecordGame[];
  ms?: number;
  /** Emojis sent */
  emojis?: number;
  off?: string[];
  /** Where it was when it was sent: how many games it had, the one on and
   *  its screen (only while it goes on) */
  at?: { n: number; g?: string; screen: string };
}

const whole = (o: Numbers): Numbers => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v)]));
/** (nothing at all: left out) */
const some = (o: Numbers): Numbers | undefined => (Object.values(o).some((v) => v > 0) ? whole(o) : undefined);

/** The server keeps up to 32 KB */
const MAX_CHARS = 30_000;

export function fiestaRecord(s: FiestaRunState): FiestaRecord {
  const track = s.track;
  const record: FiestaRecord = {
    v: 2,
    list: s.list,
    choose: s.choose,
    count: s.plan.length,
    max: s.maxPlayers,
    ids: [...s.players, ...(s.bench ?? [])].map((p) => p.id),
    ms: track ? Math.round(track.ms) : undefined,
    emojis: s.reactions[s.reactions.length - 1]?.n ?? 0,
    off: track?.off.length ? track.off : undefined,
    at: s.phase === "podium" ? undefined : { n: s.history.length, g: s.game ?? undefined, screen: s.phase },
    games: s.history.map((g, i) => ({
      g: g.game,
      t: g.team,
      p: whole(g.points),
      r: g.rounds,
      ok: g.roundsOk,
      lv: g.level,
      b: g.bonus ? Math.round(g.bonus) : undefined,
      hits: some(g.hits),
      miss: some(g.misses),
      fast: some(g.fastMs),
      parts: [g.parts.base, g.parts.speed, g.parts.extra].map(Math.round),
      mod: g.mod ?? undefined,
      ms: track?.games[i]?.map(Math.round) as GameTimes | undefined,
    })),
  };
  if (JSON.stringify(record).length <= MAX_CHARS) return record;
  // (a huge party: each game without who did what)
  return { ...record, games: record.games?.map(({ g, t, p, r, ok, lv, mod, ms }) => ({ g, t, p, r, ok, lv, mod, ms })) };
}
