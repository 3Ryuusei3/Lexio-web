/**
 * Admin, RONDAS: what the solo rounds that keep how they went say (the
 * fields of services/gameHistory HistoryRound: t, x, h, m, l…). Worked out
 * in the browser from admin_round_insights, like the word stats.
 *
 *   words   how fast and how early each word is found, and how often with
 *           no letter of it showing (only words found: how often a word is
 *           found at all is PALABRAS' job, with the dictionaries)
 *   boards  each board word: words found, perfects, the first word's time
 *   misses  words typed that aren't on the board (dictionary candidates)
 *   tags    each challenge: words found and points with it
 *   lexio   MODO LEXIO by mode and difficulty: how often it comes, when,
 *           how high it climbs, what it adds and how fast words come in it
 */
import type { HistoryRound } from "../services/gameHistory";

export interface InsightRow {
  mode: string;
  diff: string;
  /** The account or device (hashed): to count different players */
  who: string;
  r: HistoryRound;
}

export const median = (xs: number[]): number | null => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

const avg = (xs: number[]): number | null => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const sec = (ms: number) => ms / 1000;

export interface WordInsight {
  word: string;
  /** Rounds it was found in (with its time) */
  found: number;
  /** Players who found it */
  players: number;
  /** Median seconds from the clock's start */
  medianSec: number | null;
  /** Median place among the round's words (1 = the first one found) */
  medianRank: number | null;
  /** Of those times, with no letter of it showing before (0–1) */
  noHint: number;
}

export interface BoardInsight {
  key: string;
  mode: string;
  diff: string;
  word: string;
  rounds: number;
  players: number;
  /** Average share of the board's words found (0–1) */
  foundPct: number;
  /** Rounds with every word (0–1) */
  perfect: number;
  /** Median seconds to the first word */
  firstSec: number | null;
  /** Median seconds the round lasted */
  endSec: number | null;
  /** Average misses a round */
  misses: number;
}

export interface MissInsight {
  word: string;
  /** Rounds it was typed in */
  rounds: number;
  players: number;
  /** Boards it was typed on (the first few) */
  boards: string[];
}

export interface TagInsight {
  tag: string;
  rounds: number;
  foundPct: number;
  perfect: number;
  points: number | null;
  firstSec: number | null;
}

export interface LexioInsight {
  key: string;
  mode: string;
  diff: string;
  /** Rounds where MODO LEXIO could come */
  rounds: number;
  /** …and did (0–1) */
  reached: number;
  /** Median seconds to its first step */
  firstSec: number | null;
  /** Average steps a round (when it came) */
  steps: number | null;
  /** Rounds reaching SÚPER (2) / HIPER (3), of those where it came (0–1) */
  super: number;
  hyper: number;
  /** Average bar at the end when it didn't come (0–1): how near it got */
  missFill: number | null;
  /** Share of the round's points it added (when it came) */
  pointsShare: number | null;
  /** Words a minute in it and out of it (rounds where it came) */
  wpmIn: number | null;
  wpmOut: number | null;
}

export interface RoundInsights {
  rounds: number;
  players: number;
  words: WordInsight[];
  boards: BoardInsight[];
  misses: MissInsight[];
  tags: TagInsight[];
  lexio: LexioInsight[];
}

const NO_TAGS = "—";

export function computeRoundInsights(rows: InsightRow[], minCount = 3): RoundInsights {
  const words = new Map<string, { players: Set<string>; times: number[]; ranks: number[]; clean: number }>();
  const boards = new Map<
    string,
    { mode: string; diff: string; word: string; players: Set<string>; found: number[]; perfect: number; first: number[]; end: number[]; misses: number }
  >();
  const misses = new Map<string, { rounds: number; players: Set<string>; boards: Set<string> }>();
  const tags = new Map<string, { found: number[]; perfect: number; points: number[]; first: number[] }>();
  const lexio = new Map<
    string,
    {
      mode: string;
      diff: string;
      rounds: number;
      reached: number;
      first: number[];
      steps: number[];
      super: number;
      hyper: number;
      missFill: number[];
      share: number[];
      inWords: number;
      inMs: number;
      outWords: number;
      outMs: number;
    }
  >();
  const players = new Set<string>();

  for (const { mode, diff, who, r } of rows) {
    if (!r || !Array.isArray(r.f) || !r.w) continue;
    players.add(who);
    const found = r.f;
    const times = Array.isArray(r.t) ? r.t : [];
    // (SPRINT: what the level asked for; it ends there, never the whole board)
    const total = r.g ?? r.n ?? 0;
    const share = total > 0 ? Math.min(1, found.length / total) : null;
    const isPerfect = total > 0 && found.length >= total;
    const timed = times.filter((x): x is number => typeof x === "number");
    const first = timed.length ? Math.min(...timed) : null;
    const hints = r.h ?? {};

    // Words: their time, their place, a letter showing before
    let rank = 0;
    found.forEach((w, i) => {
      const at = times[i];
      if (typeof at !== "number") return;
      rank += 1;
      const e = words.get(w) ?? { players: new Set<string>(), times: [], ranks: [], clean: 0 };
      e.players.add(who);
      e.times.push(sec(at));
      e.ranks.push(rank);
      const hint = hints[w];
      if (!hint || hint[0] > at) e.clean += 1;
      words.set(w, e);
    });

    // Boards
    const bKey = `${mode}|${diff}|${r.w}`;
    const b = boards.get(bKey) ?? {
      mode, diff, word: r.w, players: new Set<string>(), found: [], perfect: 0, first: [], end: [], misses: 0,
    };
    b.players.add(who);
    if (share != null) b.found.push(share);
    if (isPerfect) b.perfect += 1;
    if (first != null) b.first.push(sec(first));
    if (typeof r.e === "number") b.end.push(sec(r.e));
    b.misses += r.x?.length ?? 0;
    boards.set(bKey, b);

    // Misses
    for (const x of r.x ?? []) {
      const m = misses.get(x) ?? { rounds: 0, players: new Set<string>(), boards: new Set<string>() };
      m.rounds += 1;
      m.players.add(who);
      if (m.boards.size < 5) m.boards.add(r.w);
      misses.set(x, m);
    }

    // Challenges (and the rounds with none, to compare)
    for (const tag of r.m?.length ? r.m : [NO_TAGS]) {
      const tg = tags.get(tag) ?? { found: [], perfect: 0, points: [], first: [] };
      if (share != null) tg.found.push(share);
      if (isPerfect) tg.perfect += 1;
      if (typeof r.p === "number") tg.points.push(r.p);
      if (first != null) tg.first.push(sec(first));
      tags.set(tag, tg);
    }

    // MODO LEXIO
    if (r.l) {
      const lKey = `${mode}|${diff}`;
      const l = lexio.get(lKey) ?? {
        mode, diff, rounds: 0, reached: 0, first: [], steps: [], super: 0, hyper: 0, missFill: [], share: [],
        inWords: 0, inMs: 0, outWords: 0, outMs: 0,
      };
      l.rounds += 1;
      const steps = r.l.s ?? [];
      if (!steps.length) l.missFill.push(r.l.fill ?? 0);
      else {
        l.reached += 1;
        l.first.push(sec(Math.min(...steps.map((s) => s[0]))));
        l.steps.push(steps.length);
        const top = Math.max(...steps.map((s) => s[2]));
        if (top >= 2) l.super += 1;
        if (top >= 3) l.hyper += 1;
        if (typeof r.p === "number" && r.p > 0) l.share.push(Math.min(1, (r.l.pts ?? 0) / r.p));
        // Time in it, clamped to the round (a step may end after it)
        const end = typeof r.e === "number" ? r.e : Math.max(...steps.map((s) => s[1]));
        const spans = steps
          .map(([a, z]) => [Math.max(0, a), Math.min(end, z)] as const)
          .filter(([a, z]) => z > a)
          .sort((p, q) => p[0] - q[0]);
        let inMs = 0;
        let reach = 0;
        for (const [a, z] of spans) {
          const from = Math.max(a, reach);
          if (z > from) inMs += z - from;
          reach = Math.max(reach, z);
        }
        const inside = (at: number) => spans.some(([a, z]) => at >= a && at < z);
        for (const at of timed) {
          if (at > end) continue;
          if (inside(at)) l.inWords += 1;
          else l.outWords += 1;
        }
        l.inMs += inMs;
        l.outMs += Math.max(0, end - inMs);
      }
      lexio.set(lKey, l);
    }
  }

  const wpm = (n: number, ms: number) => (ms > 0 ? n / (ms / 60000) : null);

  return {
    rounds: rows.length,
    players: players.size,
    words: [...words.entries()]
      .filter(([, e]) => e.times.length >= minCount)
      .map(([word, e]) => ({
        word,
        found: e.times.length,
        players: e.players.size,
        medianSec: median(e.times),
        medianRank: median(e.ranks),
        noHint: e.clean / e.times.length,
      })),
    // (every board: most come once; the page sorts and filters them)
    boards: [...boards.entries()].map(([key, b]) => ({
        key,
        mode: b.mode,
        diff: b.diff,
        word: b.word,
        rounds: Math.max(b.found.length, b.end.length),
        players: b.players.size,
        foundPct: avg(b.found) ?? 0,
        perfect: b.found.length ? b.perfect / b.found.length : 0,
        firstSec: median(b.first),
        endSec: median(b.end),
        misses: b.found.length ? b.misses / b.found.length : 0,
      })),
    misses: [...misses.entries()]
      .map(([word, m]) => ({ word, rounds: m.rounds, players: m.players.size, boards: [...m.boards] }))
      .sort((a, b) => b.players - a.players || b.rounds - a.rounds),
    tags: [...tags.entries()].map(([tag, tg]) => ({
      tag,
      rounds: tg.found.length,
      foundPct: avg(tg.found) ?? 0,
      perfect: tg.found.length ? tg.perfect / tg.found.length : 0,
      points: avg(tg.points),
      firstSec: median(tg.first),
    })),
    lexio: [...lexio.entries()].map(([key, l]) => ({
      key,
      mode: l.mode,
      diff: l.diff,
      rounds: l.rounds,
      reached: l.rounds ? l.reached / l.rounds : 0,
      firstSec: median(l.first),
      steps: avg(l.steps),
      super: l.reached ? l.super / l.reached : 0,
      hyper: l.reached ? l.hyper / l.reached : 0,
      missFill: avg(l.missFill),
      pointsShare: avg(l.share),
      wpmIn: wpm(l.inWords, l.inMs),
      wpmOut: wpm(l.outWords, l.outMs),
    })),
  };
}

export { NO_TAGS };
