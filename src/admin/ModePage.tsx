/**
 * One mode: its numbers and games per day, and in tabs whatever is known of
 * that mode only (rounds, BABEL's runs, FIESTA's mini-games, where it's left).
 */
import { useMemo, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";

import { change, digest, sumBy } from "../domain/adminStats";
import Babel from "./Babel";
import Exits from "./Exits";
import Fiesta from "./Fiesta";
import FiestaRounds from "./FiestaRounds";
import { GamesTable } from "./People";
import Rooms from "./Rooms";
import Rounds from "./Rounds";
import { byDifficulty, DIFFICULTIES, DIFFICULTY_COLORS, MODE_COLORS, useDays, useFmt } from "./hooks";
import { gamesHref, modeHref, useFilters, type Mode } from "./nav";
import { Bars, HBars, Kpis, Panel, Status } from "./ui";

type Tab = "overview" | "babel" | "minigames" | "parties" | "answers" | "rounds" | "rooms" | "exits";
const TABS: Record<Mode, Tab[]> = {
  arcade: ["overview", "rounds", "rooms", "exits"],
  babel: ["overview", "babel", "rounds", "rooms", "exits"],
  sprint: ["overview", "rounds", "rooms", "exits"],
  daily: ["overview", "rounds", "exits"],
  fiesta: ["overview", "minigames", "answers", "parties", "rooms"],
  infinite: ["overview", "rounds", "rooms", "exits"],
};

export default function ModePage({ mode, tab: asked }: { mode: Mode; tab?: string }) {
  const { t } = useTranslation();
  const days = useFilters((s) => s.days);
  const lang = useFilters((s) => s.lang);
  const tab = TABS[mode].find((x) => x === asked) ?? "overview";
  return (
    <>
      <nav className="adm-tabs">
        {TABS[mode].map((k) => (
          <a key={k} style={{ "--c": MODE_COLORS[mode] } as CSSProperties} href={modeHref(mode, k === "overview" ? undefined : k)} className={k === tab ? "is-on" : ""} aria-current={k === tab ? "page" : undefined}>
            {t(`admin.nav.tab.${k}`)}
          </a>
        ))}
        <a href={gamesHref({ mode, days, language: lang === "all" ? null : lang })}>{t("admin.nav.tab.games")} →</a>
      </nav>
      {tab === "overview" && <Overview mode={mode} />}
      {tab === "babel" && <Babel />}
      {(tab === "minigames" || tab === "parties") && <Fiesta view={tab} />}
      {tab === "answers" && <FiestaRounds />}
      {tab === "rounds" && <Rounds mode={mode} />}
      {tab === "rooms" && <Rooms mode={mode} />}
      {tab === "exits" && <Exits mode={mode} />}
    </>
  );
}

function Overview({ mode }: { mode: Mode }) {
  const { t } = useTranslation();
  const f = useFmt();
  const { days, lang } = useFilters();
  const { data, loading, error } = useDays();
  const language = lang === "all" ? undefined : lang;
  const view = useMemo(() => data && digest(data, days, { mode, language }), [data, days, mode, language]);
  if (!data || !view) return <Status loading={loading} error={error} />;

  const { total, before } = view;
  const link = (q: Record<string, string> = {}) => gamesHref({ mode, days, language, ...q });
  const row = (c: { key: string; started: number; finished: number }, field: string, label: (k: string) => string) => ({
    label: label(c.key),
    value: c.started,
    sub: t("admin.page.finishedN", { pct: f.pct(c.finished, c.started) }),
    to: c.key ? link({ [field]: c.key }) : undefined,
  });
  const split = (field: "players" | "language", label: (k: string) => string) =>
    sumBy(view.combos, field).map((c) => row(c, field, label));
  const difficulties = DIFFICULTIES.filter((d) => view.days.some((x) => x.difficulties[d]));

  return (
    <>
      <Kpis
        color={MODE_COLORS[mode]}
        items={[
          { label: t("admin.page.k.games"), trend: view.days.map((d) => d.started), value: f.n(total.started), change: change(total.started, before?.started), sub: t("admin.page.k.perDay", { n: f.n(total.started / days, 1) }), to: link() },
          { label: t("admin.page.k.finished"), value: f.pct(total.finished, total.started), sub: f.n(total.finished), to: link({ state: "finished" }) },
          { label: t("admin.page.k.abandoned"), value: f.pct(total.abandoned, total.started), sub: f.n(total.abandoned), to: link({ state: "abandoned" }) },
          { label: t("admin.page.c.avgTime"), value: f.ms(total.ended ? total.ms / total.ended : 0) },
          { label: t("admin.page.c.inRooms"), value: f.pct(total.rooms, total.started), sub: f.n(total.rooms), to: link({ players: "multi" }) },
        ]}
      />
      <Panel title={t("admin.page.perDayGames")} hint={t("admin.page.gamesPerDayModeHint")}>
        <Bars
          bars={view.days.map((d) => ({
            label: f.day(d.day),
            values: difficulties.length > 1 ? d.difficulties : { n: d.started },
            to: gamesHref({ mode, day: d.day, language }),
          }))}
          series={
            difficulties.length > 1
              ? difficulties.map((d) => ({ key: d, label: f.difficulty(d), color: DIFFICULTY_COLORS[d], to: link({ difficulty: d }) }))
              : [{ key: "n", label: t("admin.page.c.games"), color: MODE_COLORS[mode] }]
          }
        />
      </Panel>
      <div className="adm-grid3">
        {/* (FIESTA has none) */}
        {difficulties.length > 0 && (
          <Panel title={t("admin.page.c.difficulty")}>
            <HBars
              rows={sumBy(view.combos, "difficulty")
                .sort((a, b) => byDifficulty(a.key, b.key))
                .map((c) => ({ ...row(c, "difficulty", f.difficulty), color: DIFFICULTY_COLORS[c.key] }))}
              color={MODE_COLORS[mode]}
            />
          </Panel>
        )}
        <Panel title={t("admin.page.c.players")}>
          <HBars rows={split("players", (k) => t(`admin.page.players.${k}`))} color={MODE_COLORS[mode]} />
        </Panel>
        <Panel title={t("admin.page.c.language")}>
          <HBars rows={split("language", (k) => k.toUpperCase())} color={MODE_COLORS[mode]} />
        </Panel>
      </div>
      <GamesTable title={t("admin.page.latest")} filter={{ mode, language }} limit={10} all={link()} />
    </>
  );
}
