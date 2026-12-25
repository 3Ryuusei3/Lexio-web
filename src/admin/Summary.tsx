import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import { change, digest, sumBy } from "../domain/adminStats";
import { GamesTable } from "./People";
import { MODE_COLORS, STACK_ORDER, useDays, useFmt } from "./hooks";
import { SECTION_COLORS } from "./icons";
import { gamesHref, href, modeHref, useFilters } from "./nav";
import { Bars, Difficulty, Kpis, ModeName, MoreData, Panel, Rate, Status, Table } from "./ui";

/** RESUMEN: daily_stats of the period, as numbers, charts and tables */
export default function Summary() {
  const { t } = useTranslation();
  const f = useFmt();
  const days = useFilters((s) => s.days);
  const { data, loading, error } = useDays();
  const view = useMemo(() => data && digest(data, days), [data, days]);
  if (!data || !view) return <Status loading={loading} error={error} />;

  const { total, before } = view;
  const people = view.days.map((d) => d.accounts + d.guests);
  const vs = (k: "started" | "people" | "created") => change(total[k], before?.[k]);
  const modes = sumBy(view.combos, "mode");
  const top = total.started ? Math.max(0, ...modes.map((m) => m.started)) / total.started : 1;
  const mode = (m: string) => t(`admin.modes.${m}`, { defaultValue: m });

  return (
    <>
      <Kpis
        items={[
          { label: t("admin.page.k.games"), color: SECTION_COLORS.summary, trend: view.days.map((d) => d.started), value: f.n(total.started), change: vs("started"), sub: t("admin.page.k.perDay", { n: f.n(total.started / days, 1) }), to: gamesHref({ days }) },
          { label: t("admin.page.k.peopleDay"), color: SECTION_COLORS.players, trend: people, value: f.n(total.people / days, 1), change: vs("people"), sub: t("admin.page.k.peopleDaySub", { n: Math.max(0, ...people) }), to: href("usage") },
          {
            label: t("admin.page.k.finished"),
            color: SECTION_COLORS.words,
            value: f.pct(total.finished, total.started),
            sub: t("admin.page.k.finishedSub"),
            tone: total.started && total.finished / total.started < 0.7 ? "bad" : "good",
            to: href("exits"),
          },
          { label: t("admin.page.k.newAccounts"), color: SECTION_COLORS.usage, trend: view.days.map((d) => d.created), value: f.n(total.created), change: vs("created"), sub: t("admin.page.k.newAccountsSub", { n: data.totals.accounts }), to: href("players") },
          { label: t("admin.page.k.playing"), color: SECTION_COLORS.games, value: f.n(data.totals.playing), sub: t("admin.page.k.last15"), to: gamesHref({ state: "playing" }) },
          {
            label: t("admin.page.k.pending"),
            color: SECTION_COLORS.requests,
            value: f.n(data.totals.requests + data.totals.feedback),
            sub: t("admin.page.k.pendingSub", { r: data.totals.requests, c: data.totals.feedback }),
            to: href("requests", { type: !data.totals.requests && data.totals.feedback ? "feedback" : null }),
          },
        ]}
      />

      <Panel title={t("admin.page.byMode")} hint={t("admin.page.byModeHint")}>
        <Table
          rows={modes}
          rowKey={(m) => m.key}
          to={(m) => modeHref(m.key)}
          initialSort={{ key: "started", desc: true }}
          columns={[
            { key: "mode", label: t("admin.page.c.mode"), align: "left", value: (m) => mode(m.key), render: (m) => <ModeName mode={m.key} /> },
            { key: "started", label: t("admin.page.c.games"), value: (m) => m.started },
            { key: "share", label: t("admin.page.c.share"), value: (m) => m.started, render: (m) => <Rate a={m.started} b={total.started} color={MODE_COLORS[m.key]} top={top} /> },
            { key: "rooms", label: t("admin.page.c.inRooms"), value: (m) => m.rooms },
            { key: "fin", label: t("admin.page.c.finishedPct"), value: (m) => (m.started ? m.finished / m.started : 0), render: (m) => f.pct(m.finished, m.started) },
            { key: "avg", label: t("admin.page.c.avgTime"), value: (m) => (m.ended ? m.ms / m.ended : null), render: (m) => f.ms(m.ended ? m.ms / m.ended : 0) },
          ]}
        />
      </Panel>

      <div className="adm-grid2">
        <Panel title={t("admin.page.gamesPerDay")} hint={t("admin.page.gamesPerDayHint")}>
          <Bars
            bars={view.days.map((d) => ({ label: f.day(d.day), values: d.modes, to: gamesHref({ day: d.day }) }))}
            series={STACK_ORDER.map((m) => ({ key: m, label: mode(m), color: MODE_COLORS[m], to: modeHref(m) }))}
          />
        </Panel>
        <Panel title={t("admin.page.peoplePerDay")} hint={t("admin.page.peoplePerDayHint")}>
          <Bars
            bars={view.days.map((d) => ({ label: f.day(d.day), values: { a: d.accounts, g: d.guests }, to: gamesHref({ day: d.day }) }))}
            series={[
              { key: "a", label: t("admin.page.k.accounts"), color: "#b197fc" },
              { key: "g", label: t("admin.page.k.guests"), color: "#63e6be" },
            ]}
          />
        </Panel>
      </div>

      <GamesTable title={t("admin.page.latest")} limit={8} all={gamesHref()} />

      <MoreData>
        <Kpis
          items={[
            { label: t("admin.page.k.abandoned"), value: f.pct(total.abandoned, total.started), sub: f.n(total.abandoned), to: gamesHref({ state: "abandoned", days }) },
            { label: t("admin.page.k.activeDays"), value: `${view.days.filter((d) => d.started > 0).length}/${days}` },
            { label: t("admin.page.k.accounts"), value: f.n(data.totals.accounts), to: href("players") },
            { label: t("admin.page.k.guests"), value: f.n(data.totals.devices), to: href("players") },
            { label: t("admin.page.k.allGames"), value: f.n(data.totals.games), to: gamesHref() },
            { label: t("admin.page.k.db"), value: f.bytes(data.totals.db_bytes), sub: t("admin.page.k.dbOf", { pct: Math.round((data.totals.db_bytes / (500 * 1048576)) * 100) }) },
          ]}
        />
        <Panel title={t("admin.page.breakdown")} hint={t("admin.page.breakdownHint")}>
          <Table
            rows={view.combos}
            rowKey={(c) => c.key}
            to={(c) => gamesHref({ mode: c.mode, difficulty: c.difficulty, language: c.language, players: c.players, days })}
            initialSort={{ key: "started", desc: true }}
            columns={[
              { key: "mode", label: t("admin.page.c.mode"), align: "left", value: (c) => mode(c.mode), render: (c) => <ModeName mode={c.mode} /> },
              { key: "difficulty", label: t("admin.page.c.difficulty"), align: "left", value: (c) => f.difficulty(c.difficulty), render: (c) => <Difficulty d={c.difficulty} /> },
              { key: "language", label: t("admin.page.c.language"), align: "left", value: (c) => c.language.toUpperCase() },
              { key: "players", label: t("admin.page.c.players"), align: "left", value: (c) => t(`admin.page.players.${c.players}`) },
              { key: "started", label: t("admin.page.c.games"), value: (c) => c.started },
              { key: "finPct", label: t("admin.page.c.finishedPct"), value: (c) => (c.started ? c.finished / c.started : 0), render: (c) => f.pct(c.finished, c.started) },
              { key: "abRound", label: t("admin.page.c.abRound"), value: (c) => (c.abandoned ? c.abRounds / c.abandoned : null), render: (c) => (c.abandoned ? f.n(c.abRounds / c.abandoned, 1) : "–") },
              { key: "avgMs", label: t("admin.page.c.avgTime"), value: (c) => (c.ended ? c.ms / c.ended : null), render: (c) => f.ms(c.ended ? c.ms / c.ended : 0) },
            ]}
          />
        </Panel>
        <Panel title={t("admin.page.perDay")}>
          <Table
            rows={[...view.days].reverse()}
            rowKey={(d) => d.day}
            to={(d) => (d.started ? gamesHref({ day: d.day }) : null)}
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
  );
}
