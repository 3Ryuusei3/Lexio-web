/**
 * VISITAS: devices that open the game and how many get to play (admin_visits
 * + domain/visitStats). Anonymous daily totals: there's nobody behind a
 * number to go to, only that day's games.
 */
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import { change } from "../domain/adminStats";
import { computeVisits, type VisitSum } from "../domain/visitStats";
import { getAdminVisits } from "../services/admin";
import { madridDay } from "../utils/madridDay";
import { useFmt, useLoad } from "./hooks";
import { SECTION_COLORS } from "./icons";
import { gamesHref, useFilters } from "./nav";
import { Bars, HBars, Kpis, Panel, Rate, Status, Table } from "./ui";

const COLOR = SECTION_COLORS.visits;

export default function Visits() {
  const { t } = useTranslation();
  const f = useFmt();
  const days = useFilters((s) => s.days);
  const { data, loading, error } = useLoad(() => getAdminVisits(days * 2), [days], "visits");
  const v = useMemo(() => data && computeVisits(data, madridDay(), days), [data, days]);
  if (!v) return <Status loading={loading} error={error} />;

  const { total, news } = v;
  const left = total.opened - total.played;
  const played = (x: VisitSum) => t("admin.visits.playN", { pct: f.pct(x.played, x.opened) });
  const step = (key: string, n: number) => ({ label: t(`admin.visits.step.${key}`), value: n, sub: f.pct(n, news.opened) });

  return (
    <>
      <p className="adm-note">{t("admin.visits.note")}</p>
      <Kpis
        color={COLOR}
        items={[
          { label: t("admin.visits.kpi.opened"), value: f.n(total.opened), change: change(total.opened, v.before?.opened), sub: t("admin.page.k.perDay", { n: f.n(total.opened / days, 1) }), trend: v.days.map((d) => d.opened) },
          { label: t("admin.visits.kpi.played"), value: f.pct(total.played, total.opened), sub: f.n(total.played), to: gamesHref({ days }) },
          { label: t("admin.visits.kpi.left"), value: f.n(left), sub: f.pct(left, total.opened), trend: v.days.map((d) => d.opened - d.played) },
          { label: t("admin.visits.kpi.news"), value: f.n(news.opened), sub: t("admin.visits.kpi.newsSub", { pct: f.pct(news.opened, total.opened) }) },
          { label: t("admin.visits.kpi.newsPlayed"), value: f.pct(news.played, news.opened), sub: t("admin.visits.kpi.newsPlayedSub") },
          { label: t("admin.visits.kpi.returned"), value: f.pct(news.returned, news.opened), sub: t("admin.visits.kpi.returnedSub") },
        ]}
      />
      <Panel title={t("admin.visits.perDay")} hint={t("admin.visits.hint.perDay")}>
        <Bars
          bars={v.days.map((d) => ({ label: f.day(d.day), values: { p: d.played, n: d.opened - d.played }, to: d.played ? gamesHref({ day: d.day }) : undefined }))}
          series={[
            { key: "p", label: t("admin.visits.play"), color: COLOR },
            { key: "n", label: t("admin.visits.noPlay"), color: "#7a6a9e" },
          ]}
        />
      </Panel>
      <div className="adm-grid2">
        <Panel title={t("admin.visits.funnel")} hint={t("admin.visits.hint.funnel")}>
          <HBars
            color={COLOR}
            empty={t("admin.visits.none")}
            rows={news.opened ? [step("opened", news.opened), step("named", news.named), step("played", news.played), step("returned", news.returned)] : []}
          />
        </Panel>
        <Panel title={t("admin.visits.kinds")} hint={t("admin.visits.hint.kinds")}>
          <HBars
            color={COLOR}
            empty={t("admin.visits.none")}
            rows={total.opened ? [{ label: t("admin.visits.kind.back"), value: v.back.opened, sub: played(v.back) }, { label: t("admin.visits.kind.new"), value: news.opened, sub: played(news) }] : []}
          />
        </Panel>
        {([["entries", v.entries, "admin.visits.entry"], ["platforms", v.platforms, "admin.platform"]] as const).map(([key, rows, names]) => (
          <Panel key={key} title={t(`admin.visits.${key}`)} hint={t(`admin.visits.hint.${key}`)}>
            <Table
              rows={[...rows]}
              rowKey={(r) => r.key}
              empty={t("admin.visits.none")}
              initialSort={{ key: "opened", desc: true }}
              columns={[
                { key: "key", label: t(`admin.visits.c.${key}`), align: "left", value: (r) => t(`${names}.${r.key}`, { defaultValue: r.key }) },
                { key: "opened", label: t("admin.visits.kpi.opened"), value: (r) => r.opened },
                { key: "played", label: t("admin.visits.play"), value: (r) => (r.opened ? r.played / r.opened : 0), render: (r) => <Rate a={r.played} b={r.opened} color={COLOR} /> },
              ]}
            />
          </Panel>
        ))}
      </div>
    </>
  );
}
