/**
 * Admin, FIESTA: what is put in in its games (admin_fiesta_rounds, table
 * fiesta_games; see modes/fiesta/detail): which games go wrong, why what's
 * written is refused, which words people expect to be good and aren't, and
 * the boards nobody gets.
 */
import type { GameDetail, RoundDetail, Try } from "../modes/fiesta/detail";
import { median } from "./roundInsights";

export interface FiestaGameRow {
  /** Its party's room, and its game in the history (none while it goes on) */
  room: number;
  party?: number;
  /** Its place in the party */
  n: number;
  g: string;
  at: string;
  language: string;
  data: GameDetail;
}

export interface GameRounds {
  game: string;
  /** Times played, and rounds */
  games: number;
  rounds: number;
  /** Rounds nobody (together: the team) got right */
  failed: number;
  /** Things put in, and the ones that weren't good */
  tries: number;
  refused: number;
  /** Players in all its rounds, and the ones who did nothing */
  seats: number;
  idle: number;
  /** Median seconds until the first thing put in */
  firstSec: number | null;
  /** Why most were refused */
  why: string | null;
}
export interface RefusedWord {
  word: string;
  why: string;
  /** Times, and different people */
  n: number;
  people: number;
  games: string[];
  language: string;
  party?: number;
}
export interface LostRound {
  game: string;
  round: RoundDetail;
  players: number;
  tries: number;
  at: string;
  party?: number;
}
export interface FiestaRounds {
  games: GameRounds[];
  total: Omit<GameRounds, "game" | "why">;
  whys: { key: string; n: number }[];
  words: RefusedWord[];
  lost: LostRound[];
}

const isRefused = (t: Try) => t[2] !== undefined;
/** Not a word that isn't good: sent at the wrong moment, or twice */
const TIMING = new Set(["turn", "wait", "repeat", "early", "done", "short"]);
/** …and in these ones only what was typed is a word: the rest are taps on
 *  what was on the screen */
const TAPPED = new Set(["existe", "intrusa", "correcta", "rellena", "pesca", "parejas", "falso", "abecedario", "gritos"]);

export function computeFiestaRounds(rows: readonly FiestaGameRow[], only?: string): FiestaRounds {
  type Acc = GameRounds & { first: number[]; whys: Map<string, number> };
  const empty = (game: string): Acc => ({
    game, games: 0, rounds: 0, failed: 0, tries: 0, refused: 0, seats: 0, idle: 0, firstSec: null, why: null, first: [], whys: new Map(),
  });
  const games = new Map<string, Acc>();
  const all = empty("");
  const words = new Map<string, RefusedWord & { who: Set<string> }>();
  const lost: LostRound[] = [];

  for (const row of rows) {
    if (!Array.isArray(row.data?.r)) continue;
    let game = games.get(row.g);
    if (!game) games.set(row.g, (game = empty(row.g)));
    // (the table has them all; the rest, only the one picked)
    const picked = !only || only === row.g;
    const into = picked ? [game, all] : [game];
    for (const a of into) a.games += 1;
    for (const r of row.data.r) {
      const each = Object.entries(r.a ?? {});
      const tries = each.flatMap(([, list]) => list);
      const seats = Object.keys(r.p ?? {}).length;
      const refused = tries.filter(isRefused);
      for (const a of into) {
        a.rounds += 1;
        a.failed += r.ok ? 0 : 1;
        a.tries += tries.length;
        a.refused += refused.length;
        a.seats += seats;
        a.idle += r.no?.length ?? 0;
        if (tries.length) a.first.push(Math.min(...tries.map((t) => t[1])));
        for (const t of refused) a.whys.set(t[2]!, (a.whys.get(t[2]!) ?? 0) + 1);
      }
      if (!picked) continue;
      if (!r.ok) lost.push({ game: row.g, round: r, players: seats, tries: tries.length, at: row.at, party: row.party });
      if (TAPPED.has(row.g)) continue;
      for (const [id, list] of each) {
        for (const [word, , why] of list) {
          if (!why || TIMING.has(why) || word.length < 2) continue;
          const key = `${row.language}|${word}|${why}`;
          let w = words.get(key);
          if (!w) words.set(key, (w = { word, why, n: 0, people: 0, games: [], language: row.language, party: row.party, who: new Set() }));
          w.n += 1;
          w.who.add(`${row.room}|${id}`);
          if (!w.games.includes(row.g)) w.games.push(row.g);
        }
      }
    }
  }

  const byN = (m: Map<string, number>) => [...m].map(([key, n]) => ({ key, n })).sort((a, b) => b.n - a.n);
  const done = ({ first, whys, ...g }: Acc): GameRounds => {
    const m = median(first);
    return { ...g, firstSec: m === null ? null : m / 1000, why: byN(whys)[0]?.key ?? null };
  };
  const { game: _game, why: _why, ...total } = done(all);
  void _game;
  void _why;
  return {
    games: [...games.values()].map(done).sort((a, b) => b.rounds - a.rounds),
    total,
    whys: byN(all.whys),
    words: [...words.values()]
      .map(({ who, ...w }) => ({ ...w, people: who.size }))
      .sort((a, b) => b.people - a.people || b.n - a.n || a.word.localeCompare(b.word)),
    lost,
  };
}
