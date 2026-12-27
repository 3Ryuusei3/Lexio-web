/**
 * FIESTA: what its parties say (admin_fiesta + domain/fiestaInsights): each
 * mini-game (how much it's played, how long, how it goes, how often it's
 * turned down) and how the parties are set up and left.
 */
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import { computeFiesta } from "../domain/fiestaInsights";
import { PLAYABLE_GAMES } from "../modes/fiesta/catalog";
import { getFiestaParties } from "../services/admin";
import { MODE_COLORS, useFmt, useLoad } from "./hooks";
import { gamesHref, useFilters } from "./nav";
import { HBars, Kpis, Panel, Rate, Status, Table } from "./ui";

export default function Fiesta({ view }: { view: "minigames" | "parties" }) {
  const { t } = useTranslation();
  const f = useFmt();
  const { days, lang } = useFilters();
  const { data, loading, error } = useLoad(() => getFiestaParties(lang === "all" ? null : lang, days), [lang, days], "fiesta");
  const res = useMemo(() => computeFiesta(data ?? []), [data]);
  if (!data) return <Status loading={loading} error={error} />;

  const game = (id: string) => t(`fiesta.games.${id}.name`, { defaultValue: id });
  const sec = (v: number | null) => (v === null ? "–" : `${f.n(v, v < 10 ? 1 : 0)} s`);
  const link = (q: Record<string, string>) => gamesHref({ mode: "fiesta", last: days, language: lang === "all" ? null : lang, ...q });
  const never = PLAYABLE_GAMES.filter((id) => !res.games.some((x) => x.game === id && x.played)).map(game);
  const pct = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : "");
  /** `by`: what each bar's games are filtered by */
  const bars = (rows: { key: string; n: number }[], label: (k: string) => string, of: number, by: string) =>
    rows.map((r) => ({ label: label(r.key), value: r.n, sub: pct(r.n, of), to: link({ [by]: r.key }) }));
  const played = res.games.reduce((n, g) => n + g.played, 0);

  return (
    <>
      <Kpis
        color={MODE_COLORS.fiesta}
        items={[
          { label: t("admin.fiesta.kpi.parties"), value: f.n(res.parties), sub: `${t("admin.fiesta.kpi.left", { n: res.left })}${res.phones ? ` · ${t("admin.fiesta.kpi.phones", { n: res.phones })}` : ""}`, to: link({}) },
          { label: t("admin.fiesta.kpi.podium"), value: f.pct(res.finished, res.parties), sub: t("admin.fiesta.kpi.podiumSub"), to: link({ state: "finished" }) },
          { label: t("admin.fiesta.kpi.time"), value: f.ms(res.medianMs), sub: t("admin.fiesta.kpi.timeSub") },
          { label: t("admin.fiesta.kpi.players"), value: f.n(res.avgPlayers, 1) },
          { label: t("admin.fiesta.kpi.games"), value: f.n(res.avgGames, 1) },
          { label: t("admin.fiesta.kpi.emojis"), value: f.n(res.emojis) },
        ]}
      />
      {res.parties > res.detailed && <p className="adm-note">{t("admin.fiesta.old", { n: res.parties - res.detailed })}</p>}

      {view === "minigames" ? (
        <Panel title={t("admin.fiesta.tabs.minigames")} hint={t("admin.fiesta.hint.minigames")}>
          <Table
            rows={res.games}
            rowKey={(g) => g.game}
            to={(g) => (g.played ? link({ game: g.game }) : null)}
            initialSort={{ key: "played", desc: true }}
            empty={t("admin.fiesta.none")}
            columns={[
              { key: "game", label: t("admin.fiesta.c.game"), align: "left", value: (g) => game(g.game) },
              { key: "played", label: t("admin.fiesta.c.played"), value: (g) => g.played },
              { key: "off", label: t("admin.fiesta.c.off"), value: (g) => g.off },
              { key: "again", label: t("admin.fiesta.c.again"), value: (g) => g.again },
              { key: "time", label: t("admin.fiesta.c.time"), value: (g) => g.playSec, render: (g) => sec(g.playSec) },
              { key: "rules", label: t("admin.fiesta.c.rules"), value: (g) => g.rulesSec, render: (g) => sec(g.rulesSec) },
              { key: "practice", label: t("admin.fiesta.c.practice"), value: (g) => (g.timed ? g.practised / g.timed : -1), render: (g) => <Rate a={g.practised} b={g.timed} /> },
              { key: "hits", label: t("admin.fiesta.c.hits"), value: (g) => (g.hits + g.misses ? g.hits / (g.hits + g.misses) : -1), render: (g) => <Rate a={g.hits} b={g.hits + g.misses} /> },
              { key: "first", label: t("admin.fiesta.c.first"), value: (g) => g.firstSec, render: (g) => sec(g.firstSec) },
              { key: "points", label: t("admin.fiesta.c.points"), value: (g) => g.avgPoints, render: (g) => f.n(g.avgPoints) },
              { key: "zero", label: t("admin.fiesta.c.zero"), value: (g) => (g.seats ? g.zero / g.seats : -1), render: (g) => <Rate a={g.zero} b={g.seats} /> },
              { key: "made", label: t("admin.fiesta.c.made"), value: (g) => (g.full + g.half + g.none ? g.full / (g.full + g.half + g.none) : -1), render: (g) => <Rate a={g.full} b={g.full + g.half + g.none} /> },
            ]}
          />
          {res.parties > 0 && never.length > 0 && <p className="adm-note adm-note--foot">{t("admin.fiesta.never", { list: never.join(" · ") })}</p>}
        </Panel>
      ) : (
        <div className="adm-grid2">
          <Panel title={t("admin.fiesta.lists")} hint={t("admin.fiesta.hint.lists")}>
            <HBars color={MODE_COLORS.fiesta} rows={bars(res.lists, (k) => t(`fiesta.room.lists.${k}`, { defaultValue: k }), res.parties, "list")} />
          </Panel>
          <Panel title={t("admin.fiesta.chooses")} hint={t("admin.fiesta.hint.chooses")}>
            <HBars color={MODE_COLORS.fiesta} rows={bars(res.chooses, (k) => t(`fiesta.room.chooses.${k}`, { defaultValue: k }), res.detailed, "choose")} />
          </Panel>
          <Panel title={t("admin.fiesta.counts")} hint={t("admin.fiesta.hint.counts")}>
            <HBars color={MODE_COLORS.fiesta} rows={bars(res.counts, (k) => t("admin.fiesta.gamesN", { count: Number(k) }), res.parties, "count")} />
          </Panel>
          <Panel title={t("admin.fiesta.players")} hint={t("admin.fiesta.hint.players")}>
            <HBars color={MODE_COLORS.fiesta} rows={bars(res.players, (k) => t("admin.page.playersN", { n: k }), res.parties, "seats")} />
          </Panel>
          <Panel title={t("admin.fiesta.leftAfter")} hint={t("admin.fiesta.hint.leftAfter")}>
            <HBars color={MODE_COLORS.fiesta} rows={bars(res.leftAfter, (k) => t("admin.fiesta.gamesN", { count: Number(k) }), res.left, "leftAfter")} empty={t("admin.fiesta.noneLeft")} />
          </Panel>
          <Panel title={t("admin.fiesta.leftIn")} hint={t("admin.fiesta.hint.leftIn")}>
            <HBars color={MODE_COLORS.fiesta} rows={bars(res.leftIn, game, res.left, "leftIn")} empty={t("admin.fiesta.noneLeft")} />
          </Panel>
          <Panel title={t("admin.fiesta.cutIn")} hint={t("admin.fiesta.hint.cutIn", { n: res.early })}>
            <HBars color={MODE_COLORS.fiesta} rows={res.cutIn.map((r) => ({ label: game(r.key), value: r.n, sub: pct(r.n, res.early) }))} empty={t("admin.fiesta.noneCut")} />
          </Panel>
          <Panel title={t("admin.fiesta.mods")} hint={t("admin.fiesta.hint.mods")}>
            <HBars color={MODE_COLORS.fiesta} rows={bars(res.mods, (k) => t(`fiesta.mod.${k}.name`, { defaultValue: k }), played, "mod")} />
          </Panel>
        </div>
      )}
    </>
  );
}
