import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import { getAdminBreakdown, type BreakdownRow } from "../services/admin";
import { Bars, HBars, Kpis, ModeName, MoreData, Panel, Status, Table } from "./ui";
import { useFmt, useLoad } from "./hooks";
import { SECTION_COLORS } from "./icons";
import { gamesHref, useFilters } from "./nav";

/** USO: where, when and how much they play (admin_breakdown) */
export default function Usage() {
  const { t } = useTranslation();
  const f = useFmt();
  const days = useFilters((s) => s.days);
  const games = (q: Record<string, string | number>) => gamesHref({ ...q, last: days });
  const { data, loading, error } = useLoad(() => getAdminBreakdown(days), [days], "usage");

  const by = useMemo(() => {
    const m = new Map<string, BreakdownRow[]>();
    for (const r of data?.rows ?? []) m.set(r.dim, [...(m.get(r.dim) ?? []), r]);
    return (dim: BreakdownRow["dim"]) => m.get(dim) ?? [];
  }, [data]);

  const hours = useMemo(() => {
    const rows = by("hour");
    return Array.from({ length: 24 }, (_, h) => {
      const r = rows.find((x) => Number(x.k) === h);
      return { label: `${h}h`, values: { g: r?.games ?? 0 }, to: gamesHref({ hour: h, last: days }) };
    });
  }, [by, days]);

  const weekdays = t("admin.page.weekdays").split(",");

  return (
    <>
      <Status loading={loading && !data} error={error} />
      {data && (
        <>
          <Kpis
            color={SECTION_COLORS.usage}
            items={[
              { label: t("admin.page.k.people"), value: f.n(data.people), sub: t("admin.page.k.peopleSub") },
              { label: t("admin.page.k.gamesPerPerson"), value: f.n(data.people ? data.games / data.people : 0, 1), sub: t("admin.page.k.gamesPerPersonSub") },
              {
                label: t("admin.page.k.cameBack"),
                value: f.pct(
                  data.returning.filter((r) => r.k !== "1").reduce((n, r) => n + r.people, 0),
                  data.returning.reduce((n, r) => n + r.people, 0),
                ),
                sub: t("admin.page.k.cameBackSub"),
              },
            ]}
          />

          <div className="adm-grid2">
            <Panel title={t("admin.page.byHour")} hint={t("admin.page.byHourHint")}>
              <Bars bars={hours} series={[{ key: "g", label: t("admin.page.c.games"), color: SECTION_COLORS.usage }]} height={110} />
            </Panel>
            <Panel title={t("admin.page.byWeekday")} hint={t("admin.page.byWeekdayHint")}>
              <HBars color={SECTION_COLORS.players}
                rows={[1, 2, 3, 4, 5, 6, 7].map((d) => {
                  const r = by("weekday").find((x) => Number(x.k) === d);
                  return { label: weekdays[d - 1] ?? String(d), value: r?.games ?? 0, sub: r ? t("admin.page.peopleN", { n: r.people }) : "", to: games({ weekday: d }) };
                })}
              />
            </Panel>
            <Panel title={t("admin.page.byPlatform")} hint={t("admin.page.byPlatformHint")}>
              <HBars color={SECTION_COLORS.games}
                rows={by("platform").map((r) => ({
                  label: t(`admin.platform.${r.k}`, { defaultValue: r.k }),
                  value: r.games,
                  sub: t("admin.page.peopleN", { n: r.people }),
                  to: games({ platform: r.k }),
                }))}
              />
            </Panel>
            <Panel title={t("admin.page.byKind")} hint={t("admin.page.kindNote")}>
              <HBars color={SECTION_COLORS.requests}
                rows={by("kind").map((r) => ({
                  label: t(`admin.page.kind.${r.k}`),
                  value: r.games,
                  sub: r.k === "room" ? "" : t("admin.page.peopleN", { n: r.people }),
                  to: games({ who: r.k }),
                }))}
              />
            </Panel>
            <Panel title={t("admin.page.returning")} hint={t("admin.page.returningHint")}>
              <HBars color={SECTION_COLORS.words}
                rows={["1", "2-3", "4-7", "8+"].map((k) => {
                  const r = data.returning.find((x) => x.k === k);
                  return { label: t("admin.page.daysPlayed", { k, count: k === "1" ? 1 : 2 }), value: r?.people ?? 0, sub: r ? t("admin.page.gamesN", { n: r.games }) : "" };
                })}
              />
            </Panel>
          </div>

          <MoreData>
          <div className="adm-grid2">
            <Panel title={t("admin.page.byLanguage")}>
              <HBars color={SECTION_COLORS.rounds} rows={by("language").map((r) => ({ label: r.k.toUpperCase(), value: r.games, sub: t("admin.page.peopleN", { n: r.people }), to: games({ language: r.k }) }))} />
            </Panel>
            <Panel title={t("admin.page.byBuild")}>
              <Table
                rows={by("build")}
                rowKey={(r) => r.k}
                to={(r) => games({ build: r.k })}
                initialSort={{ key: "games", desc: true }}
                columns={[
                  { key: "k", label: t("admin.page.c.build"), align: "left", value: (r) => r.k },
                  { key: "games", label: t("admin.page.c.games"), value: (r) => r.games },
                  { key: "people", label: t("admin.page.c.people"), value: (r) => r.people },
                  { key: "fin", label: t("admin.page.c.finished"), value: (r) => (r.games ? r.finished / r.games : 0), render: (r) => f.pct(r.finished, r.games) },
                ]}
              />
            </Panel>
            <Panel title={t("admin.page.cohorts")} hint={t("admin.page.cohortsHint")}>
              <Table
                rows={data.cohorts}
                rowKey={(r) => r.week}
                columns={[
                  { key: "week", label: t("admin.page.c.week"), align: "left", value: (r) => r.week },
                  { key: "accounts", label: t("admin.page.k.accounts"), value: (r) => r.accounts },
                  { key: "played", label: t("admin.page.c.played"), value: (r) => r.played, render: (r) => `${r.played} (${f.pct(r.played, r.accounts)})` },
                  { key: "back", label: t("admin.page.c.backWeek"), value: (r) => r.back, render: (r) => `${r.back} (${f.pct(r.back, r.accounts)})` },
                ]}
              />
            </Panel>
          </div>

          <Panel title={t("admin.page.combos")}>
            <Table
              rows={by("combo")}
              rowKey={(r) => r.k}
              to={(r) => {
                const [mode, difficulty, language, players] = r.k.split("|");
                return games({ mode, difficulty, language, players });
              }}
              initialSort={{ key: "games", desc: true }}
              columns={[
                { key: "mode", label: t("admin.page.c.mode"), align: "left", value: (r) => r.k.split("|")[0], render: (r) => <ModeName mode={r.k.split("|")[0]} /> },
                { key: "difficulty", label: t("admin.page.c.difficulty"), align: "left", value: (r) => f.difficulty(r.k.split("|")[1]) },
                { key: "language", label: t("admin.page.c.language"), align: "left", value: (r) => r.k.split("|")[2].toUpperCase() },
                { key: "players", label: t("admin.page.c.players"), align: "left", value: (r) => t(`admin.page.players.${r.k.split("|")[3]}`) },
                { key: "games", label: t("admin.page.c.games"), value: (r) => r.games },
                { key: "people", label: t("admin.page.c.people"), value: (r) => r.people },
                { key: "fin", label: t("admin.page.c.finished"), value: (r) => (r.games ? r.finished / r.games : 0), render: (r) => f.pct(r.finished, r.games) },
              ]}
            />
          </Panel>
          </MoreData>
        </>
      )}
    </>
  );
}
