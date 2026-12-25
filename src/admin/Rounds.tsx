/**
 * RONDAS: what the solo rounds that keep how they went say (since
 * word-timing): the quickest words, the easiest boards, the words people
 * try that aren't there, what each challenge costs and what MODO LEXIO
 * does. admin_round_insights + domain/roundInsights.
 */
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { computeRoundInsights, NO_TAGS, type InsightRow } from "../domain/roundInsights";
import { getRoundInsights } from "../services/admin";
import { byDifficulty, useFmt, useLoad } from "./hooks";
import { perLanguage, useFilters, useParam } from "./nav";
import { Choice, Kpis, Panel, Rate, Status, Table } from "./ui";

type Tab = "words" | "boards" | "misses" | "tags" | "lexio";
const TABS: Tab[] = ["words", "boards", "misses", "tags", "lexio"];

/** `mode`: inside a mode's page, only its rounds */
export default function Rounds({ mode: only }: { mode?: string }) {
  const { t } = useTranslation();
  const f = useFmt();
  const { days, lang } = useFilters();
  const [tab, setTab] = useParam<Tab>("view", "words");
  const [picked, setMode] = useParam<string>("mode", "all");
  const mode = only ?? picked;
  const [diff, setDiff] = useParam<string>("difficulty", "all");
  const [min, setMin] = useState(3);
  const [search, setSearch] = useState("");
  const { data, loading, error } = useLoad(
    async () => (await perLanguage(lang, (l) => getRoundInsights(l, days))).flat(),
    [lang, days],
    "rounds",
  );

  const modes = useMemo(() => [...new Set((data ?? []).map((r) => r.mode))].sort(), [data]);
  const diffs = useMemo(() => [...new Set((data ?? []).map((r) => r.diff))].sort(byDifficulty), [data]);
  const rows = useMemo<InsightRow[]>(
    () => (data ?? []).filter((r) => (mode === "all" || r.mode === mode) && (diff === "all" || r.diff === diff)),
    [data, mode, diff],
  );
  const res = useMemo(() => computeRoundInsights(rows, min), [rows, min]);
  const q = search.trim().toLowerCase();
  const match = (w: string) => !q || w.includes(q);
  const modeName = (m: string) => t(`admin.modes.${m}`, { defaultValue: m });
  const diffName = (d: string) => f.difficulty(d);
  const tagName = (tag: string) =>
    tag === NO_TAGS
      ? t("admin.rounds.noTags")
      : tag.startsWith("boss:")
        ? `${t("admin.rounds.boss")} ${tag.slice(5)}`
        : tag;

  return (
    <>
      <p className="adm-note">{t("admin.rounds.note")}</p>
      <div className="adm-toolbar">
        {!only && <Choice value={mode} options={[{ key: "all", label: t("admin.page.all") }, ...modes.map((m) => ({ key: m, label: modeName(m) }))]} onChange={setMode} />}
        <Choice value={diff} options={[{ key: "all", label: t("admin.page.all") }, ...diffs.map((d) => ({ key: d, label: diffName(d) }))]} onChange={setDiff} />
      </div>
      <Status loading={loading && !data} error={error} />
      {data && (
        <>
          <Kpis
            items={[
              { label: t("admin.rounds.kpi.rounds"), value: f.n(res.rounds) },
              { label: t("admin.rounds.kpi.players"), value: f.n(res.players) },
              { label: t("admin.rounds.kpi.boards"), value: f.n(res.boards.length) },
              { label: t("admin.rounds.kpi.misses"), value: f.n(res.misses.length) },
            ]}
          />
          <div className="adm-toolbar">
            <Choice value={tab} options={TABS.map((k) => ({ key: k, label: t(`admin.rounds.tabs.${k}`) }))} onChange={setTab} />
            {tab === "words" && (
              <Choice value={min} options={[1, 3, 5, 10].map((m) => ({ key: m, label: t("admin.words.min", { n: m }) }))} onChange={setMin} />
            )}
            {(tab === "words" || tab === "boards" || tab === "misses") && (
              <input className="adm-input" value={search} placeholder={t("admin.words.search")} onChange={(e) => setSearch(e.target.value)} />
            )}
          </div>

          {tab === "words" && (
            <Panel title={t("admin.rounds.tabs.words")} hint={t("admin.rounds.hint.words")}>
              <Table
                rows={res.words.filter((w) => match(w.word))}
                rowKey={(w) => w.word}
                limit={300}
                initialSort={{ key: "found", desc: true }}
                columns={[
                  { key: "word", label: t("admin.page.c.word"), align: "left", value: (w) => w.word },
                  { key: "found", label: t("admin.rounds.c.foundTimes"), value: (w) => w.found },
                  { key: "players", label: t("admin.rounds.kpi.players"), value: (w) => w.players },
                  { key: "sec", label: t("admin.rounds.c.medianSec"), value: (w) => w.medianSec, render: (w) => `${f.n(w.medianSec, 1)} s` },
                  { key: "rank", label: t("admin.rounds.c.medianRank"), value: (w) => w.medianRank, render: (w) => f.n(w.medianRank, 1) },
                  { key: "clean", label: t("admin.rounds.c.noHint"), value: (w) => w.noHint, render: (w) => <Rate a={w.noHint} /> },
                ]}
              />
            </Panel>
          )}

          {tab === "boards" && (
            <Panel title={t("admin.rounds.tabs.boards")} hint={t("admin.rounds.hint.boards")}>
              <Table
                rows={res.boards.filter((b) => match(b.word))}
                rowKey={(b) => b.key}
                limit={300}
                initialSort={{ key: "rounds", desc: true }}
                columns={[
                  { key: "word", label: t("admin.page.c.board"), align: "left", value: (b) => b.word },
                  { key: "mode", label: t("admin.page.c.mode"), align: "left", value: (b) => modeName(b.mode) },
                  { key: "diff", label: t("admin.page.c.difficulty"), align: "left", value: (b) => diffName(b.diff) },
                  { key: "rounds", label: t("admin.page.c.rounds"), value: (b) => b.rounds },
                  { key: "players", label: t("admin.rounds.kpi.players"), value: (b) => b.players },
                  { key: "found", label: t("admin.rounds.c.foundPct"), value: (b) => b.foundPct, render: (b) => <Rate a={b.foundPct} /> },
                  { key: "perfect", label: t("admin.rounds.c.perfect"), value: (b) => b.perfect, render: (b) => <Rate a={b.perfect} /> },
                  { key: "first", label: t("admin.rounds.c.firstSec"), value: (b) => b.firstSec, render: (b) => `${f.n(b.firstSec, 1)} s` },
                  { key: "end", label: t("admin.rounds.c.endSec"), value: (b) => b.endSec, render: (b) => `${f.n(b.endSec, 0)} s` },
                  { key: "misses", label: t("admin.rounds.c.missesAvg"), value: (b) => b.misses, render: (b) => f.n(b.misses, 1) },
                ]}
              />
            </Panel>
          )}

          {tab === "misses" && (
            <Panel title={t("admin.rounds.tabs.misses")} hint={t("admin.rounds.hint.misses")}>
              <Table
                rows={res.misses.filter((m) => match(m.word))}
                rowKey={(m) => m.word}
                limit={300}
                columns={[
                  { key: "word", label: t("admin.page.c.word"), align: "left", value: (m) => m.word },
                  { key: "players", label: t("admin.rounds.kpi.players"), value: (m) => m.players },
                  { key: "rounds", label: t("admin.page.c.rounds"), value: (m) => m.rounds },
                  { key: "boards", label: t("admin.page.c.boards"), align: "left", value: (m) => m.boards.join(", ") },
                ]}
              />
            </Panel>
          )}

          {tab === "tags" && (
            <Panel title={t("admin.rounds.tabs.tags")} hint={t("admin.rounds.hint.tags")}>
              <Table
                rows={res.tags}
                rowKey={(x) => x.tag}
                initialSort={{ key: "rounds", desc: true }}
                columns={[
                  { key: "tag", label: t("admin.rounds.c.tag"), align: "left", value: (x) => tagName(x.tag) },
                  { key: "rounds", label: t("admin.page.c.rounds"), value: (x) => x.rounds },
                  { key: "found", label: t("admin.rounds.c.foundPct"), value: (x) => x.foundPct, render: (x) => <Rate a={x.foundPct} /> },
                  { key: "perfect", label: t("admin.rounds.c.perfect"), value: (x) => x.perfect, render: (x) => <Rate a={x.perfect} /> },
                  { key: "points", label: t("admin.rounds.c.points"), value: (x) => x.points, render: (x) => f.n(x.points, 0) },
                  { key: "first", label: t("admin.rounds.c.firstSec"), value: (x) => x.firstSec, render: (x) => `${f.n(x.firstSec, 1)} s` },
                ]}
              />
            </Panel>
          )}

          {tab === "lexio" && (
            <Panel title={t("admin.rounds.tabs.lexio")} hint={t("admin.rounds.hint.lexio")}>
              <Table
                rows={res.lexio}
                rowKey={(l) => l.key}
                initialSort={{ key: "rounds", desc: true }}
                columns={[
                  { key: "mode", label: t("admin.page.c.mode"), align: "left", value: (l) => modeName(l.mode) },
                  { key: "diff", label: t("admin.page.c.difficulty"), align: "left", value: (l) => diffName(l.diff) },
                  { key: "rounds", label: t("admin.page.c.rounds"), value: (l) => l.rounds },
                  { key: "reached", label: t("admin.rounds.c.reached"), value: (l) => l.reached, render: (l) => <Rate a={l.reached} /> },
                  { key: "first", label: t("admin.rounds.c.lexioFirst"), value: (l) => l.firstSec, render: (l) => `${f.n(l.firstSec, 1)} s` },
                  { key: "steps", label: t("admin.rounds.c.steps"), value: (l) => l.steps, render: (l) => f.n(l.steps, 1) },
                  { key: "super", label: t("admin.rounds.c.super"), value: (l) => l.super, render: (l) => <Rate a={l.super} /> },
                  { key: "hyper", label: t("admin.rounds.c.hyper"), value: (l) => l.hyper, render: (l) => <Rate a={l.hyper} /> },
                  { key: "miss", label: t("admin.rounds.c.missFill"), value: (l) => l.missFill, render: (l) => (l.missFill == null ? "–" : <Rate a={l.missFill} />) },
                  { key: "share", label: t("admin.rounds.c.pointsShare"), value: (l) => l.pointsShare, render: (l) => (l.pointsShare == null ? "–" : <Rate a={l.pointsShare} />) },
                  { key: "in", label: t("admin.rounds.c.wpmIn"), value: (l) => l.wpmIn, render: (l) => f.n(l.wpmIn, 1) },
                  { key: "out", label: t("admin.rounds.c.wpmOut"), value: (l) => l.wpmOut, render: (l) => f.n(l.wpmOut, 1) },
                ]}
              />
            </Panel>
          )}
        </>
      )}
    </>
  );
}
