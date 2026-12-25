import { describe, expect, it } from "vitest";
import { computeVisits, type VisitRow } from "./visitStats";

const row = (day: string, kind: "new" | "back", x: Partial<VisitRow>): VisitRow => ({
  day, kind, platform: "mobile", entry: "direct", opened: 0, named: 0, played: 0, returned: 0, ...x,
});

describe("computeVisits", () => {
  const rows = [
    row("2026-12-10", "back", { opened: 4, played: 1 }),
    row("2026-12-24", "new", { opened: 10, named: 8, played: 6, returned: 3 }),
    row("2026-12-25", "back", { opened: 5, played: 5, entry: "room" }),
    row("2026-12-25", "new", { opened: 2, played: 0, platform: "desktop" }),
  ];
  it("who opens and plays, the new ones apart, against the period before", () => {
    const v = computeVisits(rows, "2026-12-25", 7);
    expect(v.days).toHaveLength(7);
    expect(v.days[6]).toEqual({ day: "2026-12-25", opened: 7, played: 5 });
    expect(v.total).toEqual({ opened: 17, played: 11 });
    expect(v.news).toEqual({ opened: 12, played: 6, named: 8, returned: 3 });
    expect(v.before).toBeNull();
    expect(computeVisits(rows, "2026-12-25", 30).before).toBeNull();
    expect(computeVisits(rows, "2026-12-25", 10).before).toEqual({ opened: 4, played: 1 });
    expect(v.entries.map((e) => e.key)).toEqual(["direct", "room"]);
  });
});
