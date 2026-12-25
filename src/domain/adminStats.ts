/**
 * Admin: the days of a period out of daily_stats (admin_summary), whole or
 * for one mode / language, and the same period just before to compare with.
 * It's asked for twice the days it shows (up to the server's 400).
 */
import type { AdminSummary } from "../services/admin";

export const daysToAsk = (days: number) => (days * 2 <= 400 ? days * 2 : days);

export interface Totals {
  started: number;
  finished: number;
  abandoned: number;
  rooms: number;
  /** Time of the ones that ended */
  ms: number;
  ended: number;
  created: number;
  /** Players of each day, added up */
  people: number;
}

export interface Combo extends Omit<Totals, "created" | "people" | "rooms"> {
  key: string;
  mode: string;
  difficulty: string;
  language: string;
  players: string;
  abRounds: number;
}

export interface DayStats {
  day: string;
  started: number;
  finished: number;
  abandoned: number;
  accounts: number;
  guests: number;
  created: number;
  /** Games started by mode, and by difficulty */
  modes: Record<string, number>;
  difficulties: Record<string, number>;
}

export interface Digest {
  days: DayStats[];
  combos: Combo[];
  total: Totals;
  /** The period before (null: it wasn't asked for, or nothing in it) */
  before: Totals | null;
}

const none = (): Totals => ({ started: 0, finished: 0, abandoned: 0, rooms: 0, ms: 0, ended: 0, created: 0, people: 0 });

export function digest(data: AdminSummary, days: number, only: { mode?: string; language?: string } = {}): Digest {
  const list: DayStats[] = [];
  const d = new Date(`${data.from}T12:00:00Z`);
  const asked = daysToAsk(days);
  d.setUTCDate(d.getUTCDate() + asked - days);
  for (let i = 0; i < days; i++) {
    list.push({ day: d.toISOString().slice(0, 10), started: 0, finished: 0, abandoned: 0, accounts: 0, guests: 0, created: 0, modes: {}, difficulties: {} });
    d.setUTCDate(d.getUTCDate() + 1);
  }
  const byDay = new Map(list.map((x) => [x.day, x]));
  const combos = new Map<string, Combo>();
  const total = none();
  const before = none();

  for (const r of data.days) {
    const day = byDay.get(r.day);
    const sum = day ? total : before;
    if (r.mode === "all") {
      sum.created += r.new_accounts;
      sum.people += r.accounts + r.devices;
      if (day) {
        day.accounts = r.accounts;
        day.guests = r.devices;
        day.created = r.new_accounts;
      }
      continue;
    }
    if ((only.mode && r.mode !== only.mode) || (only.language && r.language !== only.language)) continue;
    const ended = r.finished + r.abandoned;
    sum.started += r.started;
    sum.finished += r.finished;
    sum.abandoned += r.abandoned;
    sum.ms += r.duration_ms;
    sum.ended += ended;
    if (r.players === "multi") sum.rooms += r.started;
    if (!day) continue;
    day.started += r.started;
    day.finished += r.finished;
    day.abandoned += r.abandoned;
    day.modes[r.mode] = (day.modes[r.mode] ?? 0) + r.started;
    day.difficulties[r.difficulty] = (day.difficulties[r.difficulty] ?? 0) + r.started;
    const key = `${r.mode}|${r.difficulty}|${r.language}|${r.players}`;
    const c = combos.get(key) ?? {
      key, mode: r.mode, difficulty: r.difficulty, language: r.language, players: r.players,
      started: 0, finished: 0, abandoned: 0, ms: 0, ended: 0, abRounds: 0,
    };
    c.started += r.started;
    c.finished += r.finished;
    c.abandoned += r.abandoned;
    c.ms += r.duration_ms;
    c.ended += ended;
    c.abRounds += r.abandoned_rounds;
    combos.set(key, c);
  }
  return { days: list, combos: [...combos.values()], total, before: asked > days && before.started > 0 ? before : null };
}

/** The combos added up by one of their fields, most played first */
export function sumBy(combos: readonly Combo[], field: "mode" | "difficulty" | "language" | "players") {
  const m = new Map<string, Combo & { rooms: number }>();
  for (const c of combos) {
    const x = m.get(c[field]) ?? { ...c, key: c[field], started: 0, finished: 0, abandoned: 0, ms: 0, ended: 0, abRounds: 0, rooms: 0 };
    x.started += c.started;
    x.finished += c.finished;
    x.abandoned += c.abandoned;
    x.ms += c.ms;
    x.ended += c.ended;
    x.abRounds += c.abRounds;
    if (c.players === "multi") x.rooms += c.started;
    m.set(c[field], x);
  }
  return [...m.values()].sort((a, b) => b.started - a.started);
}

/** Now against before: 0.1 = 10% more (null: nothing to compare with) */
export const change = (now: number, before: number | undefined): number | null =>
  before ? now / before - 1 : null;
