/**
 * Admin, FIESTA: what the parties say (admin_fiesta, games.data.fiesta; see
 * modes/fiesta/record). The ones from before December 2026 only have the
 * list and each game's points; the ones from before the history, nothing.
 *
 *   games   by mini-game: times played, how long, how it goes, turned down
 *   setup   what the hosts pick (list, roulette or by hand, how many)
 *   left    after how many games the parties with no podium are left
 */
import type { FiestaRecord } from "../modes/fiesta/record";
import { median } from "./roundInsights";

export interface FiestaPartyRow {
  id: number;
  at: string;
  language: string;
  state: "playing" | "finished" | "abandoned";
  players: number;
  name?: string;
  room?: string;
  ms?: number;
  fiesta?: FiestaRecord;
  /** Best first */
  seats?: { n: string | null; s: number }[];
}

export interface FiestaGameInsight {
  game: string;
  /** Times played, and in how many parties */
  played: number;
  parties: number;
  together: number;
  /** Median seconds playing it / on its rules */
  playSec: number | null;
  rulesSec: number | null;
  /** Times it was practised first, of the ones with times */
  practised: number;
  timed: number;
  /** Turned down from its rules */
  off: number;
  /** Played again from its points */
  again: number;
  hits: number;
  misses: number;
  /** Average points a player gets, and players with none */
  avgPoints: number | null;
  zero: number;
  seats: number;
  /** Median seconds of the first right answer */
  firstSec: number | null;
  /** Together: made it, half way, not */
  full: number;
  half: number;
  none: number;
}

export interface Count {
  key: string;
  n: number;
}

export interface FiestaInsights {
  parties: number;
  finished: number;
  left: number;
  /** With how it went (record v2) */
  detailed: number;
  medianMs: number | null;
  avgPlayers: number | null;
  avgGames: number | null;
  emojis: number;
  games: FiestaGameInsight[];
  lists: Count[];
  chooses: Count[];
  counts: Count[];
  players: Count[];
  mods: Count[];
  leftAfter: Count[];
  leftIn: Count[];
  /** Ended from OPCIONES: how many, and the games that were on */
  early: number;
  cutIn: Count[];
  /** Without a main screen */
  phones: number;
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const values = (o?: Record<string, number>) => Object.values(o ?? {}).map((v) => Number(v) || 0);
const seconds = (ms: number[]) => {
  const m = median(ms);
  return m === null ? null : m / 1000;
};

export function computeFiesta(rows: readonly FiestaPartyRow[]): FiestaInsights {
  type Acc = FiestaGameInsight & { in: Set<number>; play: number[]; rules: number[]; first: number[]; points: number[] };
  const games = new Map<string, Acc>();
  const of = (game: string): Acc => {
    let g = games.get(game);
    if (!g) {
      g = {
        game, played: 0, parties: 0, together: 0, playSec: null, rulesSec: null, practised: 0, timed: 0, off: 0, again: 0,
        hits: 0, misses: 0, avgPoints: null, zero: 0, seats: 0, firstSec: null, full: 0, half: 0, none: 0,
        in: new Set(), play: [], rules: [], first: [], points: [],
      };
      games.set(game, g);
    }
    return g;
  };
  const tally = () => {
    const m = new Map<string, number>();
    return {
      add: (k: string | number | undefined) => k !== undefined && m.set(String(k), (m.get(String(k)) ?? 0) + 1),
      byCount: () => [...m].map(([key, n]) => ({ key, n })).sort((a, b) => b.n - a.n),
      byKey: () => [...m].map(([key, n]) => ({ key, n })).sort((a, b) => Number(a.key) - Number(b.key)),
    };
  };
  const [lists, chooses, counts, players, mods, leftAfter, leftIn, cutIn] = Array.from({ length: 8 }, tally);

  for (const r of rows) {
    const f = r.fiesta;
    players.add(r.players);
    lists.add(f?.list);
    chooses.add(f?.choose);
    counts.add(f?.count);
    if (r.state === "abandoned" && f?.at) {
      leftAfter.add(f.at.n);
      leftIn.add(f.at.g);
    }
    cutIn.add(f?.cut?.g);
    for (const id of f?.off ?? []) of(id).off += 1;
    for (const i of f?.again ?? []) if (f?.games?.[i]?.g) of(f.games[i].g).again += 1;
    for (const g of f?.games ?? []) {
      if (!g?.g) continue;
      const a = of(g.g);
      a.played += 1;
      a.in.add(r.id);
      if (g.t === "juntos") a.together += 1;
      if (g.lv === "full" || g.lv === "half" || g.lv === "none") a[g.lv] += 1;
      mods.add(g.mod);
      const points = values(g.p);
      a.points.push(...points);
      a.zero += points.filter((n) => n <= 0).length;
      a.seats += points.length;
      a.hits += sum(values(g.hits));
      a.misses += sum(values(g.miss));
      const fast = values(g.fast).filter((n) => n > 0);
      if (fast.length) a.first.push(Math.min(...fast));
      if (g.ms) {
        a.timed += 1;
        a.rules.push(g.ms[0]);
        a.play.push(g.ms[1]);
        if (g.ms[2] > 0) a.practised += 1;
      }
    }
  }

  const finished = rows.filter((r) => r.state === "finished");
  const withGames = rows.filter((r) => r.fiesta?.games);
  return {
    parties: rows.length,
    finished: finished.length,
    left: rows.filter((r) => r.state === "abandoned").length,
    detailed: rows.filter((r) => (r.fiesta?.v ?? 1) >= 2).length,
    medianMs: median(finished.flatMap((r) => (r.ms ? [r.ms] : []))),
    avgPlayers: rows.length ? sum(rows.map((r) => r.players)) / rows.length : null,
    avgGames: withGames.length ? sum(withGames.map((r) => r.fiesta!.games!.length)) / withGames.length : null,
    emojis: sum(rows.map((r) => r.fiesta?.emojis ?? 0)),
    games: [...games.values()]
      .map(({ in: parties, play, rules, first, points, ...g }) => ({
        ...g,
        parties: parties.size,
        playSec: seconds(play),
        rulesSec: seconds(rules),
        firstSec: seconds(first),
        avgPoints: points.length ? sum(points) / points.length : null,
      }))
      .sort((a, b) => b.played - a.played),
    lists: lists.byCount(),
    chooses: chooses.byCount(),
    counts: counts.byKey(),
    players: players.byKey(),
    mods: mods.byCount(),
    leftAfter: leftAfter.byKey(),
    leftIn: leftIn.byCount(),
    early: rows.filter((r) => r.fiesta?.early).length,
    cutIn: cutIn.byCount(),
    phones: rows.filter((r) => r.fiesta?.phones).length,
  };
}
