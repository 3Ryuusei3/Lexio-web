/**
 * SALAS: how rooms go (admin_rooms + domain/roomsInsights): how many start,
 * the wait, who comes late or leaves, how they end. The server works it out
 * when it archives a room, so it doesn't depend on the players' app version.
 */
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import { computeRooms, type RoomMode } from "../domain/roomsInsights";
import { getAdminRooms } from "../services/admin";
import { MODE_COLORS, useFmt, useLoad } from "./hooks";
import { SECTION_COLORS } from "./icons";
import { gamesHref, useFilters } from "./nav";
import { HBars, Kpis, ModeName, Panel, Rate, Status, Table } from "./ui";

/** `mode`: inside a mode's page, only its rooms */
export default function Rooms({ mode }: { mode?: string }) {
  const { t } = useTranslation();
  const f = useFmt();
  const { days, lang } = useFilters();
  const { data, loading, error } = useLoad(() => getAdminRooms(lang === "all" ? null : lang, days), [lang, days], "rooms");
  const res = useMemo(() => data && computeRooms(data, mode), [data, mode]);
  if (!res) return <Status loading={loading} error={error} />;

  const { total: all } = res;
  const color = mode ? MODE_COLORS[mode] : SECTION_COLORS.rooms;
  const link = (q: Record<string, string> = {}) =>
    gamesHref({ mode, players: "multi", last: days, language: lang === "all" ? null : lang, ...q });
  const sum = (rows: { n: number }[]) => rows.reduce((n, r) => n + r.n, 0);
  const bars = (rows: { key: string; n: number }[], label: (k: string) => string, by: string) =>
    rows.map((r) => ({ label: label(r.key), value: r.n, sub: f.pct(r.n, sum(rows)), to: link({ [by]: r.key }) }));

  return (
    <>
      <Kpis
        color={color}
        items={[
          { label: t("admin.rooms.kpi.made"), value: f.n(all.made), sub: t("admin.rooms.kpi.madeSub", { n: all.started }), to: link() },
          { label: t("admin.rooms.kpi.finished"), value: f.pct(all.finished, all.started), sub: t("admin.rooms.kpi.finishedSub"), to: link({ state: "finished" }) },
          { label: t("admin.rooms.kpi.players"), value: f.n(all.avgPlayers, 1) },
          { label: t("admin.rooms.kpi.wait"), value: f.ms(all.medianWait), sub: t("admin.rooms.kpi.waitSub") },
          { label: t("admin.rooms.kpi.time"), value: f.ms(all.medianMs), sub: t("admin.fiesta.kpi.timeSub") },
          { label: t("admin.rooms.kpi.left"), value: f.pct(all.withLeft, all.known), sub: t("admin.rooms.kpi.leftSub") },
        ]}
      />
      {all.started > all.known && <p className="adm-note">{t("admin.rooms.old", { n: all.started - all.known })}</p>}
      {!mode && (
        <Panel title={t("admin.page.byMode")} hint={t("admin.rooms.hint.modes")}>
          <Table<RoomMode>
            rows={res.modes}
            rowKey={(m) => m.mode}
            to={(m) => (m.started ? link({ mode: m.mode }) : null)}
            initialSort={{ key: "made", desc: true }}
            columns={[
              { key: "mode", label: t("admin.page.c.mode"), align: "left", value: (m) => m.mode, render: (m) => <ModeName mode={m.mode} /> },
              { key: "made", label: t("admin.rooms.c.made"), value: (m) => m.made },
              { key: "started", label: t("admin.rooms.c.started"), value: (m) => (m.made ? m.started / m.made : 0), render: (m) => <Rate a={m.started} b={m.made} /> },
              { key: "finished", label: t("admin.page.c.finished"), value: (m) => (m.started ? m.finished / m.started : 0), render: (m) => <Rate a={m.finished} b={m.started} /> },
              { key: "players", label: t("admin.page.seats"), value: (m) => m.avgPlayers, render: (m) => f.n(m.avgPlayers, 1) },
              { key: "wait", label: t("admin.rooms.c.wait"), value: (m) => m.medianWait, render: (m) => f.ms(m.medianWait) },
              { key: "ms", label: t("admin.rooms.c.time"), value: (m) => m.medianMs, render: (m) => f.ms(m.medianMs) },
              { key: "late", label: t("admin.rooms.c.late"), value: (m) => (m.known ? m.withLate / m.known : -1), render: (m) => <Rate a={m.withLate} b={m.known} /> },
              { key: "left", label: t("admin.rooms.c.left"), value: (m) => (m.known ? m.withLeft / m.known : -1), render: (m) => <Rate a={m.withLeft} b={m.known} /> },
            ]}
          />
        </Panel>
      )}
      <div className="adm-grid2">
        <Panel title={t("admin.page.seats")} hint={t("admin.rooms.hint.players")}>
          <HBars color={color} rows={bars(res.players, (k) => t("admin.page.playersN", { n: k }), "seats")} />
        </Panel>
        <Panel title={t("admin.rooms.ends")} hint={t("admin.rooms.hint.ends")}>
          <HBars color={color} rows={bars(res.ends, (k) => t(`admin.rooms.end.${k}`), "roomEnd")} empty={t("admin.rooms.none")} />
        </Panel>
        {/* (FIESTA and SPRINT say it their own way) */}
        {(!mode || res.at.length > 0) && (
          <Panel title={t("admin.rooms.at")} hint={t("admin.rooms.hint.at")}>
            <HBars color={color} rows={bars(res.at, (k) => t(`admin.exits.screen.${k}`), "roomAt")} empty={t("admin.rooms.none")} />
          </Panel>
        )}
        <Panel title={t("admin.rooms.unstarted")} hint={t("admin.rooms.hint.unstarted")}>
          <HBars
            color={color}
            empty={t("admin.rooms.none")}
            rows={
              res.alone + res.waiting
                ? [
                    { label: t("admin.rooms.waiting"), value: res.waiting, sub: f.pct(res.waiting, all.made) },
                    { label: t("admin.rooms.alone"), value: res.alone, sub: f.pct(res.alone, all.made) },
                  ]
                : []
            }
          />
        </Panel>
      </div>
    </>
  );
}
