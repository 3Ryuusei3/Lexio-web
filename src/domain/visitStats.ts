/**
 * Admin, VISITAS: devices that open the game and get to play, out of the
 * daily totals (admin_visits). Asked for twice the days, to compare.
 */
export interface VisitRow {
  day: string;
  kind: "new" | "back";
  platform: string;
  entry: string;
  opened: number;
  named: number;
  played: number;
  returned: number;
}

export interface VisitSum {
  opened: number;
  played: number;
}

const sum = (rows: VisitRow[], k: "opened" | "named" | "played" | "returned") => rows.reduce((n, r) => n + r[k], 0);
/** (a play can get here without its opening: never more than all of them) */
const both = (rows: VisitRow[]): VisitSum => {
  const opened = sum(rows, "opened");
  return { opened, played: Math.min(opened, sum(rows, "played")) };
};

export function computeVisits(rows: VisitRow[], today: string, days: number) {
  const back = (n: number) => {
    const d = new Date(`${today}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - n);
    return d.toISOString().slice(0, 10);
  };
  const from = back(days - 1);
  const now = rows.filter((r) => r.day >= from && r.day <= today);
  const before = rows.filter((r) => r.day < from && r.day >= back(days * 2 - 1));
  const news = now.filter((r) => r.kind === "new");
  const split = (field: "entry" | "platform") =>
    [...new Set(now.map((r) => r[field]))]
      .map((key) => ({ key, ...both(now.filter((r) => r[field] === key)) }))
      .sort((a, b) => b.opened - a.opened);
  return {
    days: Array.from({ length: days }, (_, i) => {
      const day = back(days - 1 - i);
      return { day, ...both(now.filter((r) => r.day === day)) };
    }),
    total: both(now),
    before: before.length ? both(before) : null,
    /** The new ones, step by step */
    news: { ...both(news), named: sum(news, "named"), returned: sum(news, "returned") },
    back: both(now.filter((r) => r.kind === "back")),
    entries: split("entry"),
    platforms: split("platform"),
  };
}
