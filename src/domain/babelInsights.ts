/**
 * Admin, BABEL: what the runs say (admin_game_info's `babel`): the
 * finished ones (run_scores.details) and the solo ones left (their info).
 *
 *   cards     offered and picked in the choices, offered and bought in the
 *             shops, in the final hand, and how runs with it end
 *   families  cards picked of each family, and runs led by it
 *   paths     elite or normal at each crossroads, and elite floors passed
 *   shop      each item offered / bought, rerolls, Tragaperras, chest
 *   events    each reward offered / chosen
 *   bosses    runs that reach the boss, and beat it
 *   plans     what each strategy card is set to
 *   ends      the floor where runs end (lost, won, left)
 */
import { CARD_BY_ID, CARD_FAMILIES, PLAY_FAMILIES } from "../modes/babel/cards";
import type { BabelLogEntry } from "../store/useBabelStore";

export interface BabelRunRow {
  ended: "finished" | "abandoned";
  diff: string;
  players: "single" | "multi";
  won: boolean;
  level: number | null;
  score: number | null;
  ms: number | null;
  boss: string | null;
  /** Finished: the cards as owned ({ id, upgraded }); left: "id" or "id+" */
  cards: ({ id: string; upgraded?: boolean } | string)[] | null;
  log: BabelLogEntry[] | null;
  floors: { floor: number; passed?: boolean; perfect?: boolean; elite?: boolean; bonus?: boolean; boss?: boolean }[] | null;
  exit?: { screen?: string; phase?: string } | null;
}

const ids = (cards: BabelRunRow["cards"]) =>
  (cards ?? []).map((c) => (typeof c === "string" ? c.replace(/\+$/, "") : c.id));

export interface CardInsight {
  id: string;
  kind: string;
  rarity: string;
  families: string[];
  offered: number;
  picked: number;
  shopOffered: number;
  bought: number;
  /** Runs that ended with it in hand */
  runs: number;
  wins: number;
  /** Average floor those runs reached */
  avgLevel: number | null;
}

export interface FamilyInsight {
  family: string;
  picked: number;
  /** Runs where it was the family with most cards (3+) */
  led: number;
  wins: number;
  avgLevel: number | null;
}

export interface CountRow {
  key: string;
  offered: number;
  chosen: number;
  /** Shop: coins spent on it */
  spent?: number;
}

export interface BabelInsights {
  runs: number;
  finished: number;
  abandoned: number;
  wins: number;
  avgLevel: number | null;
  cards: CardInsight[];
  families: FamilyInsight[];
  /** Crossroads by floor: elite / normal taken, elite floors played and passed */
  paths: { floor: number; elite: number; normal: number; played: number; passed: number }[];
  shop: CountRow[];
  rerolls: { shop: number; shopCoins: number; choice: number };
  /** Card choices, and how many ended with none taken */
  choices: { all: number; none: number };
  jackpot: { plays: number; paid: number; won: number; spread: number[] };
  chest: { opens: number; empty: number; cards: Record<string, number> };
  events: CountRow[];
  bosses: { boss: string; reached: number; beaten: number }[];
  plans: { card: string; pick: string; times: number }[];
  /** Runs ending on each floor: lost, won, left */
  ends: { floor: number; lost: number; won: number; left: number }[];
  /** Where the runs left were left (screen or phase) */
  leftAt: Record<string, number>;
}

const add = <K extends string | number>(m: Map<K, number>, k: K, n = 1) => m.set(k, (m.get(k) ?? 0) + n);

export function computeBabelInsights(rows: BabelRunRow[]): BabelInsights {
  const cards = new Map<string, Omit<CardInsight, "kind" | "rarity" | "families" | "avgLevel"> & { levels: number[] }>();
  const card = (id: string) => {
    let c = cards.get(id);
    if (!c) {
      c = { id, offered: 0, picked: 0, shopOffered: 0, bought: 0, runs: 0, wins: 0, levels: [] };
      cards.set(id, c);
    }
    return c;
  };
  const famPicked = new Map<string, number>();
  const famLed = new Map<string, { led: number; wins: number; levels: number[] }>();
  const paths = new Map<number, { floor: number; elite: number; normal: number; played: number; passed: number }>();
  const path = (floor: number) => {
    let p = paths.get(floor);
    if (!p) {
      p = { floor, elite: 0, normal: 0, played: 0, passed: 0 };
      paths.set(floor, p);
    }
    return p;
  };
  const shop = new Map<string, CountRow>();
  const shopRow = (key: string) => {
    let r = shop.get(key);
    if (!r) {
      r = { key, offered: 0, chosen: 0, spent: 0 };
      shop.set(key, r);
    }
    return r;
  };
  const events = new Map<string, CountRow>();
  const eventRow = (key: string) => {
    let r = events.get(key);
    if (!r) {
      r = { key, offered: 0, chosen: 0 };
      events.set(key, r);
    }
    return r;
  };
  const rerolls = { shop: 0, shopCoins: 0, choice: 0 };
  const choices = { all: 0, none: 0 };
  const jackpot = { plays: 0, paid: 0, won: 0, spread: Array.from({ length: 16 }, () => 0) };
  const chest = { opens: 0, empty: 0, cards: {} as Record<string, number> };
  const bosses = new Map<string, { boss: string; reached: number; beaten: number }>();
  const plans = new Map<string, number>();
  const ends = new Map<number, { floor: number; lost: number; won: number; left: number }>();
  const leftAt = new Map<string, number>();
  let finished = 0;
  let wins = 0;
  const levels: number[] = [];

  for (const run of rows) {
    const level = run.level ?? 0;
    if (run.ended === "finished") finished += 1;
    if (run.won) wins += 1;
    levels.push(level);
    const end = ends.get(level) ?? { floor: level, lost: 0, won: 0, left: 0 };
    if (run.ended === "abandoned") {
      end.left += 1;
      add(leftAt, run.exit?.phase || run.exit?.screen || "?");
    } else if (run.won) end.won += 1;
    else end.lost += 1;
    ends.set(level, end);

    // The final hand
    const hand = [...new Set(ids(run.cards))];
    for (const id of hand) {
      const c = card(id);
      c.runs += 1;
      if (run.won) c.wins += 1;
      c.levels.push(level);
    }
    // The family it was led by (most cards, 3 or more)
    const famCount = new Map<string, number>();
    for (const id of hand) for (const f of CARD_FAMILIES[id] ?? []) if (PLAY_FAMILIES.includes(f)) add(famCount, f);
    const top = [...famCount.entries()].sort((a, b) => b[1] - a[1])[0];
    if (top && top[1] >= 3) {
      const fl = famLed.get(top[0]) ?? { led: 0, wins: 0, levels: [] };
      fl.led += 1;
      if (run.won) fl.wins += 1;
      fl.levels.push(level);
      famLed.set(top[0], fl);
    }

    // Elite floors played
    for (const fl of run.floors ?? []) {
      if (!fl.elite) continue;
      const p = path(fl.floor);
      p.played += 1;
      if (fl.passed !== false) p.passed += 1;
    }
    // The boss
    if (run.boss && (run.floors ?? []).some((f) => f.boss || f.floor >= 10)) {
      const b = bosses.get(run.boss) ?? { boss: run.boss, reached: 0, beaten: 0 };
      b.reached += 1;
      if (run.won) b.beaten += 1;
      bosses.set(run.boss, b);
    }

    for (const e of run.log ?? []) {
      switch (e.type) {
        case "pick":
          choices.all += 1;
          if (!e.id) choices.none += 1;
          for (const id of e.offered ?? []) card(id).offered += 1;
          if (e.id) {
            card(e.id).picked += 1;
            for (const f of CARD_FAMILIES[e.id] ?? []) if (PLAY_FAMILIES.includes(f)) add(famPicked, f);
          }
          break;
        case "shop":
        case "reroll": {
          if (e.type === "reroll" && !e.offered) {
            rerolls.choice += 1;
            break;
          }
          if (e.type === "reroll") {
            rerolls.shop += 1;
            rerolls.shopCoins += e.price ?? 0;
          }
          for (const o of e.offered ?? []) {
            if (o.startsWith("card:")) {
              card(o.slice(5)).shopOffered += 1;
              shopRow("card").offered += 1;
            } else shopRow(o).offered += 1;
          }
          break;
        }
        case "buy": {
          const row = shopRow(e.item ?? "?");
          row.chosen += 1;
          row.spent! += e.price ?? 0;
          if (e.item === "card" && e.id) card(e.id).bought += 1;
          if (e.item === "jackpot" && typeof e.got === "number") {
            jackpot.plays += 1;
            jackpot.paid += e.price ?? 0;
            jackpot.won += e.got;
            jackpot.spread[Math.max(0, Math.min(15, e.got))] += 1;
          }
          if (e.item === "chest" && e.got !== undefined) {
            chest.opens += 1;
            if (!e.got) chest.empty += 1;
            else chest.cards[String(e.got)] = (chest.cards[String(e.got)] ?? 0) + 1;
          }
          break;
        }
        case "event":
          if (e.item === "elite" || e.item === "normal") {
            const p = path(e.floor + 1);
            if (e.item === "elite") p.elite += 1;
            else p.normal += 1;
            break;
          }
          for (const o of e.offered ?? []) eventRow(o).offered += 1;
          if (e.item) eventRow(e.item).chosen += 1;
          break;
        case "plan":
          if (e.id && e.got != null) add(plans, `${e.id}|${e.got}`);
          break;
      }
    }
  }

  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

  return {
    runs: rows.length,
    finished,
    abandoned: rows.length - finished,
    wins,
    avgLevel: avg(levels),
    cards: [...cards.values()].map(({ levels: lv, ...c }) => ({
      ...c,
      kind: CARD_BY_ID[c.id]?.kind ?? "?",
      rarity: CARD_BY_ID[c.id]?.rarity ?? "?",
      families: CARD_FAMILIES[c.id] ?? [],
      avgLevel: avg(lv),
    })),
    families: PLAY_FAMILIES.map((family) => {
      const fl = famLed.get(family);
      return { family, picked: famPicked.get(family) ?? 0, led: fl?.led ?? 0, wins: fl?.wins ?? 0, avgLevel: avg(fl?.levels ?? []) };
    }),
    paths: [...paths.values()].sort((a, b) => a.floor - b.floor),
    shop: [...shop.values()],
    rerolls,
    choices,
    jackpot,
    chest,
    events: [...events.values()],
    bosses: [...bosses.values()],
    plans: [...plans.entries()].map(([k, times]) => {
      const [c, pick] = k.split("|");
      return { card: c, pick, times };
    }),
    ends: [...ends.values()].sort((a, b) => a.floor - b.floor),
    leftAt: Object.fromEntries(leftAt),
  };
}
