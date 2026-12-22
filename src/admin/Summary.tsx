import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { getAdminSummary, type DailyRow } from "../services/admin";
import { Bars, Choice, Kpis, MoreData, Panel, Status, Table } from "./ui";
import { MODE_COLORS, useFmt, useLoad } from "./hooks";

export const PERIODS = [7, 30, 90, 365] as const;
const MODES = ["arcade", "infinite", "babel", "daily", "fiesta", "sprint"];

interface Combo {
  key: string;
  mode: string;
  difficulty: string;
  language: string;
  players: string;
  started: number;
  finished: number;
  abandoned: number;
  abRounds: number;
  rounds: number;
  ms: number;
  accounts: number;
  devices: number;
}

/** RESUMEN: daily_stats of the period, as numbers, charts and tables */
export default function Summary({ goWords }: { goWords: () => void }) {
  const { t } = useTranslation();
  const f = useFmt();
  const [days, setDays] = useState<(typeof PERIODS)[number]>(30);
  const { data, loading, error } = useLoad(() => getAdminSummary(days), [days]);

  const view = useMemo(() => {
    if (!data) return null;
    const list: string[] = [];
    const d0 = new Date(`${data.from}T12:00:00Z`);
    for (let i = 0; i < days; i++) {
      list.push(d0.toISOString().slice(0, 10));
      d0.setUTCDate(d0.getUTCDate() + 1);
    }
    const all = new Map<string, DailyRow>();
    const perMode = new Map<string, Record<string, number>>();
    const combos = new Map<string, Combo>();
    for (const r of data.days) {
      if (r.mode === "all") {
        all.set(r.day, r);
        continue;
      }
      const m = perMode.get(r.day) ?? {};
      m[r.mode] = (m[r.mode] ?? 0) + r.started;
      perMode.set(r.day, m);
      const key = `${r.mode}|${r.difficulty}|${r.language}|${r.players}`;
      const c =
        combos.get(key) ??
        ({ key, mode: r.mode, difficulty: r.difficulty, language: r.language, players: r.players,
           started: 0, finished: 0, abandoned: 0, abRounds: 0, rounds: 0, ms: 0, accounts: 0, devices: 0 } as Combo);
      c.started += r.started;
      c.finished += r.finished;
      c.abandoned += r.abandoned;
      c.abRounds += r.abandoned_rounds;
      c.rounds += r.rounds;
      c.ms += r.duration_ms;
      c.accounts += r.accounts;
      c.devices += r.devices;
      combos.set(key, c);
    }
    const daysRows = list.map((day) => {
      const a = all.get(day);
      return {
        day,
        started: a?.started ?? 0,
        finished: a?.finished ?? 0,
        abandoned: a?.abandoned ?? 0,
        accounts: a?.accounts ?? 0,
        guests: a?.devices ?? 0,
        created: a?.new_accounts ?? 0,
        modes: perMode.get(day) ?? {},
      };
    });
    const sum = (k: "started" | "finished" | "abandoned" | "created") => daysRows.reduce((n, d) => n + d[k], 0);
    const people = daysRows.map((d) => d.accounts + d.guests);
    const modes = new Map<string, { mode: string; started: number; finished: number; ms: number; ended: number; rooms: number }>();
    for (const c of combos.values()) {
      const m = modes.get(c.mode) ?? { mode: c.mode, started: 0, finished: 0, ms: 0, ended: 0, rooms: 0 };
      m.started += c.started;
      m.finished += c.finished;
      m.ms += c.ms;
      m.ended += c.finished + c.abandoned;
      if (c.players === "multi") m.rooms += c.started;
      modes.set(c.mode, m);
    }
    return {
      byMode: [...modes.values()],
      daysRows,
      combos: [...combos.values()],
      total: { started: sum("started"), finished: sum("finished"), abandoned: sum("abandoned"), created: sum("created") },
      avgPeople: people.reduce((a, b) => a + b, 0) / Math.max(1, people.length),
      maxPeople: Math.max(0, ...people),
      activeDays: daysRows.filter((d) => d.started > 0).length,
    };
  }, [data, days]);

  const short = (day: string) => day.slice(5).split("-").reverse().join("/");

  return (
    <>
      <div className="adm-toolbar">
        <Choice
          value={days}
          options={PERIODS.map((p) => ({ key: p, label: t("admin.page.days", { n: p }) }))}
          onChange={setDays}
        />
      </div>
      <Status loading={loading && !data} error={error} />
      {data && view && (
        <>
          <Kpis
            items={[
              { label: t("admin.page.k.games"), value: f.n(view.total.started), sub: t("admin.page.k.perDay", { n: f.n(view.total.started / days, 1) }) },
              { label: t("admin.page.k.peopleDay"), value: f.n(view.avgPeople, 1), sub: t("admin.page.k.peopleDaySub", { n: view.maxPeople }) },
              {
                label: t("admin.page.k.finished"),
                value: f.pct(view.total.finished, view.total.started),
                sub: t("admin.page.k.finishedSub"),
                tone: view.total.started && view.total.finished / view.total.started < 0.7 ? "bad" : "good",
              },
              { label: t("admin.page.k.newAccounts"), value: f.n(view.total.created), sub: t("admin.page.k.newAccountsSub", { n: data.totals.accounts }) },
              { label: t("admin.page.k.playing"), value: f.n(data.totals.playing), sub: t("admin.page.k.last15") },
              {
                label: t("admin.page.k.pending"),
                value: (
                  <button type="button" className="adm-link" onClick={goWords}>
                    {f.n(data.totals.requests + data.totals.feedback)}
                  </button>
                ),
                sub: t("admin.page.k.pendingSub", { r: data.totals.requests, c: data.totals.feedback }),
              },
            ]}
          />

          <div className="adm-grid2">
            <Panel title={t("admin.page.gamesPerDay")} hint={t("admin.page.gamesPerDayHint")}>
              <Bars
                bars={view.daysRows.map((d) => ({ label: short(d.day), values: d.modes }))}
                series={MODES.map((m) => ({ key: m, label: t(`modes.${m}`), color: MODE_COLORS[m] }))}
              />
            </Panel>
            <Panel title={t("admin.page.peoplePerDay")} hint={t("admin.page.peoplePerDayHint")}>
              <Bars
                bars={view.daysRows.map((d) => ({ label: short(d.day), values: { a: d.accounts, g: d.guests } }))}
                series={[
                  { key: "a", label: t("admin.page.k.accounts"), color: "#b197fc" },
                  { key: "g", label: t("admin.page.k.guests"), color: "#63e6be" },
                ]}
              />
            </Panel>
          </div>

          <Panel title={t("admin.page.byMode")} hint={t("admin.page.byModeHint")}>
            <Table
              rows={view.byMode}
              rowKey={(m) => m.mode}
              initialSort={{ key: "started", desc: true }}
              columns={[
                { key: "mode", label: t("admin.page.c.mode"), align: "left", value: (m) => t(`modes.${m.mode}`), render: (m) => <><i className="adm-dot" style={{ background: MODE_COLORS[m.mode] }} />{t(`modes.${m.mode}`)}</> },
                { key: "started", label: t("admin.page.c.games"), value: (m) => m.started },
                { key: "share", label: t("admin.page.c.share"), value: (m) => m.started, render: (m) => f.pct(m.started, view.total.started) },
                { key: "rooms", label: t("admin.page.c.inRooms"), value: (m) => m.rooms },
                { key: "fin", label: t("admin.page.c.finishedPct"), value: (m) => (m.started ? m.finished / m.started : 0), render: (m) => f.pct(m.finished, m.started) },
                { key: "avg", label: t("admin.page.c.avgTime"), value: (m) => (m.ended ? m.ms / m.ended : null), render: (m) => f.ms(m.ended ? m.ms / m.ended : 0) },
              ]}
            />
          </Panel>

          <MoreData>
            <Kpis
              items={[
                { label: t("admin.page.k.abandoned"), value: f.pct(view.total.abandoned, view.total.started), sub: f.n(view.total.abandoned) },
                { label: t("admin.page.k.activeDays"), value: `${view.activeDays}/${days}` },
                { label: t("admin.page.k.accounts"), value: f.n(data.totals.accounts) },
                { label: t("admin.page.k.guests"), value: f.n(data.totals.devices) },
                { label: t("admin.page.k.allGames"), value: f.n(data.totals.games) },
                { label: t("admin.page.k.db"), value: f.bytes(data.totals.db_bytes), sub: t("admin.page.k.dbOf", { pct: Math.round((data.totals.db_bytes / (500 * 1048576)) * 100) }) },
              ]}
            />
            <Panel title={t("admin.page.breakdown")} hint={t("admin.page.breakdownHint")}>
              <Table
                rows={view.combos}
                rowKey={(c) => c.key}
                initialSort={{ key: "started", desc: true }}
                columns={[
                  { key: "mode", label: t("admin.page.c.mode"), align: "left", value: (c) => t(`modes.${c.mode}`) },
                  { key: "difficulty", label: t("admin.page.c.difficulty"), align: "left", value: (c) => (c.difficulty ? t(`difficulties.${c.difficulty}`, { defaultValue: c.difficulty }) : "–") },
                  { key: "language", label: t("admin.page.c.language"), align: "left", value: (c) => c.language.toUpperCase() },
                  { key: "players", label: t("admin.page.c.players"), align: "left", value: (c) => t(`admin.page.players.${c.players}`) },
                  { key: "started", label: t("admin.page.c.games"), value: (c) => c.started },
                  { key: "finPct", label: t("admin.page.c.finishedPct"), value: (c) => (c.started ? c.finished / c.started : 0), render: (c) => f.pct(c.finished, c.started) },
                  { key: "abRound", label: t("admin.page.c.abRound"), value: (c) => (c.abandoned ? c.abRounds / c.abandoned : null), render: (c) => (c.abandoned ? f.n(c.abRounds / c.abandoned, 1) : "–") },
                  { key: "avgMs", label: t("admin.page.c.avgTime"), value: (c) => (c.finished + c.abandoned ? c.ms / (c.finished + c.abandoned) : null), render: (c) => f.ms(c.finished + c.abandoned ? c.ms / (c.finished + c.abandoned) : 0) },
                ]}
              />
            </Panel>
            <Panel title={t("admin.page.perDay")}>
              <Table
                rows={[...view.daysRows].reverse()}
                rowKey={(d) => d.day}
                limit={31}
                columns={[
                  { key: "day", label: t("admin.page.c.day"), align: "left", value: (d) => d.day },
                  { key: "started", label: t("admin.page.c.games"), value: (d) => d.started },
                  { key: "finished", label: t("admin.page.c.finished"), value: (d) => d.finished },
                  { key: "abandoned", label: t("admin.page.c.abandoned"), value: (d) => d.abandoned },
                  { key: "accounts", label: t("admin.page.k.accounts"), value: (d) => d.accounts },
                  { key: "guests", label: t("admin.page.k.guests"), value: (d) => d.guests },
                  { key: "created", label: t("admin.page.c.newAccounts"), value: (d) => d.created },
                ]}
              />
            </Panel>
          </MoreData>
        </>
      )}
    </>
  );
}
