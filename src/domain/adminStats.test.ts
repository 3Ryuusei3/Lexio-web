import { describe, expect, it } from "vitest";

import type { AdminSummary, DailyRow } from "../services/admin";
import { change, daysToAsk, digest, sumBy } from "./adminStats";

const row = (p: Partial<DailyRow>): DailyRow => ({
  day: "2026-12-20", mode: "arcade", difficulty: "easy", language: "es", players: "single", started: 0, finished: 0,
  abandoned: 0, abandoned_rounds: 0, rounds: 0, duration_ms: 0, accounts: 0, devices: 0, new_accounts: 0, ...p,
});

describe("the days of a period", () => {
  // Asked for 14 days (12–25 December) to show the last 7
  const data = {
    from: "2026-12-12",
    totals: {} as AdminSummary["totals"],
    days: [
      row({ day: "2026-12-18", started: 4, finished: 2, abandoned: 2, duration_ms: 400 }),
      row({ day: "2026-12-19", started: 3, finished: 3, duration_ms: 300 }),
      row({ day: "2026-12-25", mode: "fiesta", difficulty: "", players: "multi", started: 2, finished: 1, abandoned: 1 }),
      row({ day: "2026-12-25", language: "en", difficulty: "hard", started: 1, finished: 1 }),
      row({ day: "2026-12-25", mode: "all", started: 3, accounts: 2, devices: 1, new_accounts: 1 }),
      row({ day: "2026-12-18", mode: "all", started: 4, accounts: 1 }),
    ],
  } satisfies AdminSummary;

  it("this period and the one before", () => {
    const r = digest(data, 7);
    expect(r.days.map((d) => d.day)).toEqual(["2026-12-19", "2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25"]);
    expect(r.total).toMatchObject({ started: 6, finished: 5, abandoned: 1, rooms: 2, created: 1, people: 3 });
    expect(r.before).toMatchObject({ started: 4, finished: 2, people: 1 });
    expect(r.days[6].modes).toEqual({ fiesta: 2, arcade: 1 });
    expect(change(r.total.started, r.before?.started)).toBe(0.5);
    expect(sumBy(r.combos, "mode").map((m) => [m.key, m.started, m.rooms])).toEqual([["arcade", 4, 0], ["fiesta", 2, 2]]);
  });

  it("only a mode, a language", () => {
    expect(digest(data, 7, { mode: "fiesta" }).total.started).toBe(2);
    expect(digest(data, 7, { mode: "fiesta" }).before).toBeNull();
    expect(digest(data, 7, { language: "en" }).total.started).toBe(1);
  });

  it("a year has no year before", () => {
    expect([daysToAsk(7), daysToAsk(90), daysToAsk(365)]).toEqual([14, 180, 365]);
    expect(change(3, undefined)).toBeNull();
  });
});
