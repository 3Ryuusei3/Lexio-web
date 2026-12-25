/**
 * DÓNDE SE DEJA: how solo games end, where they're left, the time on the
 * screens between rounds and the page hidden (admin_game_info +
 * domain/exitInsights). Only games played since game_info.
 */
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import { computeExits } from "../domain/exitInsights";
import { useFmt, useGameInfo } from "./hooks";
import { gamesHref, useFilters, useParam } from "./nav";
import { Choice, ModeName, Panel, Status, Table } from "./ui";

/** `mode`: inside a mode's page, only its games */
export default function Exits({ mode: only }: { mode?: string }) {
  const { t } = useTranslation();
  const f = useFmt();
  const { days, lang } = useFilters();
  const [picked, setMode] = useParam<string>("mode", "all");
  const mode = only ?? picked;
  const { data, loading, error } = useGameInfo(lang, days);
  const modes = useMemo(() => [...new Set((data?.games ?? []).map((g) => g.mode))].sort(), [data]);
  const res = useMemo(
    () => computeExits((data?.games ?? []).filter((g) => mode === "all" || g.mode === mode)),
    [data, mode],
  );
  const modeName = (m: string) => t(`admin.modes.${m}`, { defaultValue: m });
  const screenName = (s: string) => t(`admin.exits.screen.${s}`, { defaultValue: s });
  const pct = (a: number, b: number) => f.pct(a, b);

  return (
    <>
      <p className="adm-note">{t("admin.exits.note")}</p>
      {!only && (
        <div className="adm-toolbar">
          <Choice value={mode} options={[{ key: "all", label: t("admin.page.all") }, ...modes.map((m) => ({ key: m, label: modeName(m) }))]} onChange={setMode} />
        </div>
      )}
      <Status loading={loading && !data} error={error} />
      {data && (
        <>
          <Panel title={t("admin.exits.modes")} hint={t("admin.exits.hint.modes")}>
            <Table
              rows={res.modes}
              rowKey={(m) => m.mode}
              empty={t("admin.babel.none")}
              columns={[
                ...(only ? [] : [{ key: "mode", label: t("admin.page.c.mode"), align: "left" as const, value: (m: { mode: string }) => modeName(m.mode), render: (m: { mode: string }) => <ModeName mode={m.mode} /> }]),
                { key: "games", label: t("admin.page.c.games"), value: (m) => m.games },
                { key: "finished", label: t("admin.page.c.finished"), value: (m) => m.finished, render: (m) => `${m.finished} · ${pct(m.finished, m.games)}` },
                { key: "left", label: t("admin.exits.c.left"), value: (m) => m.left, render: (m) => `${m.left} · ${pct(m.left, m.games)}` },
                { key: "inRound", label: t("admin.exits.c.inRound"), value: (m) => m.leftInRound, render: (m) => `${m.leftInRound} · ${pct(m.leftInRound, m.left)}` },
                { key: "roundSec", label: t("admin.exits.c.roundSec"), value: (m) => m.leftRoundSec, render: (m) => (m.leftRoundSec == null ? "–" : `${f.n(m.leftRoundSec, 0)} s`) },
                { key: "closed", label: t("admin.exits.c.closed"), value: (m) => m.closed, render: (m) => `${m.closed} · ${pct(m.closed, m.games)}` },
                { key: "saved", label: t("admin.exits.c.saved"), value: (m) => m.saved },
                { key: "hidden", label: t("admin.exits.c.hidden"), value: (m) => m.hiddenGames, render: (m) => `${m.hiddenGames} · ${pct(m.hiddenGames, m.games)}` },
                { key: "hiddenShare", label: t("admin.exits.c.hiddenShare"), value: (m) => m.hiddenShare, render: (m) => (m.hiddenShare == null ? "–" : `${Math.round(m.hiddenShare * 100)}%`) },
              ]}
            />
          </Panel>
          <Panel title={t("admin.exits.where")} hint={t("admin.exits.hint.where")}>
            <Table
              rows={res.exits}
              rowKey={(e) => `${e.mode}|${e.screen}`}
              empty={t("admin.babel.none")}
              initialSort={{ key: "games", desc: true }}
              columns={[
                ...(only ? [] : [{ key: "mode", label: t("admin.page.c.mode"), align: "left" as const, value: (e: { mode: string }) => modeName(e.mode), render: (e: { mode: string }) => <ModeName mode={e.mode} /> }]),
                { key: "screen", label: t("admin.babel.c.screen"), align: "left", value: (e) => screenName(e.screen) },
                { key: "games", label: t("admin.page.c.games"), value: (e) => e.games },
              ]}
            />
          </Panel>
          <Panel title={t("admin.exits.levels")} hint={t("admin.exits.hint.levels")}>
            <Table
              rows={res.levels}
              rowKey={(e) => `${e.mode}|${e.level}`}
              to={(e) => gamesHref({ mode: e.mode, level: e.level, state: "abandoned", language: lang === "all" ? null : lang, last: days })}
              empty={t("admin.babel.none")}
              initialSort={{ key: "level" }}
              columns={[
                ...(only ? [] : [{ key: "mode", label: t("admin.page.c.mode"), align: "left" as const, value: (e: { mode: string }) => modeName(e.mode), render: (e: { mode: string }) => <ModeName mode={e.mode} /> }]),
                { key: "level", label: t("admin.page.c.level"), value: (e) => e.level },
                { key: "games", label: t("admin.page.c.games"), value: (e) => e.games },
              ]}
            />
          </Panel>
          <Panel title={t("admin.exits.screens")} hint={t("admin.exits.hint.screens")}>
            <Table
              rows={res.screens}
              rowKey={(s) => `${s.mode}|${s.screen}`}
              empty={t("admin.babel.none")}
              initialSort={{ key: "visits", desc: true }}
              columns={[
                ...(only ? [] : [{ key: "mode", label: t("admin.page.c.mode"), align: "left" as const, value: (s: { mode: string }) => modeName(s.mode), render: (s: { mode: string }) => <ModeName mode={s.mode} /> }]),
                { key: "screen", label: t("admin.babel.c.screen"), align: "left", value: (s) => screenName(s.screen) },
                { key: "visits", label: t("admin.exits.c.visits"), value: (s) => s.visits },
                { key: "avg", label: t("admin.exits.c.avgSec"), value: (s) => s.avgSec, render: (s) => `${f.n(s.avgSec, 1)} s` },
              ]}
            />
          </Panel>
        </>
      )}
    </>
  );
}
