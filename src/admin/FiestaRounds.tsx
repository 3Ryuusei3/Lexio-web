/**
 * FIESTA: what people put in in its games (admin_fiesta_rounds +
 * domain/fiestaRounds): the games that go wrong, the words that aren't
 * accepted, why, and the rounds nobody gets.
 */
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import { computeFiestaRounds, type LostRound } from "../domain/fiestaRounds";
import type { RoundDetail } from "../modes/fiesta/detail";
import { getFiestaRounds } from "../services/admin";
import { MODE_COLORS, useFmt, useLoad } from "./hooks";
import { gameHref, useFilters, useParam } from "./nav";
import { HBars, Kpis, Panel, Rate, Select, Status, Table } from "./ui";

const useNames = () => {
  const { t } = useTranslation();
  return {
    game: (id: string) => t(`fiesta.games.${id}.name`, { defaultValue: id }),
    why: (id: string) => t(`admin.fiesta.why.${id}`, { defaultValue: id }),
    /** (¿EXISTE?'s answers are yes and no; a TIC TAC order, its words) */
    said: (game: string, what: string) => (game === "existe" ? t(`admin.fiesta.said.${what}`, { defaultValue: what }) : what),
  };
};

/** One round: what was on the screens and what each one put in */
export function RoundTries({ game, round: r, who, title }: { game: string; round: RoundDetail; who?: (id: string) => string; title?: string }) {
  const { t } = useTranslation();
  const f = useFmt();
  const names = useNames();
  // (a number, or TIC TAC's orders: not for reading)
  const answer = r.s && game !== "tictac" && !(r.w ?? []).some((w) => r.s!.split(" ").includes(w)) ? r.s : null;
  const right = new Set(game === "tictac" ? [] : (r.s ?? "").split(" "));
  return (
    <dl className="adm-board adm-tries">
      {(!!r.w?.length || title) && (
        <div>
          <dt>
            {title ?? t("admin.fiesta.shown")}
            <small>
              {t(r.ok ? "admin.fiesta.gotIt" : "admin.fiesta.nobody")} · {f.ms(r.ms)}
            </small>
          </dt>
          <dd>
            {r.w?.map((w, i) => (
              <span key={i} className={right.has(w) ? "is-found" : ""}>
                {w}
              </span>
            ))}
            {answer && (
              <span className="is-found">
                <small className="is-label">{t("admin.fiesta.answer")}</small>
                {names.said(game, answer)}
              </span>
            )}
          </dd>
        </div>
      )}
      {Object.keys(r.p).map((id, i) => {
        const tries = r.a?.[id] ?? [];
        return (
          <div key={id}>
            <dt>
              {who?.(id) ?? t("admin.fiesta.playerN", { n: i + 1 })}
              <small>{t("admin.fiesta.pointsN", { n: f.n(r.p[id]) })}</small>
            </dt>
            <dd>
              {!tries.length && <span>{t(r.no?.includes(Number(id)) ? "admin.fiesta.nothing" : "admin.fiesta.noTries")}</span>}
              {tries.map(([what, ms, why], k) => (
                <span key={k} className={why ? "is-wrong" : "is-found"}>
                  {names.said(game, what)}
                  <small>
                    {f.n(ms / 1000, 1)} s{why && !(why === "wrong" && what) ? ` · ${names.why(why)}` : ""}
                  </small>
                </span>
              ))}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

export default function FiestaRounds() {
  const { t } = useTranslation();
  const f = useFmt();
  const names = useNames();
  const { days, lang } = useFilters();
  const [only, pick] = useParam<string>("game", "");
  const { data, loading, error } = useLoad(() => getFiestaRounds(lang === "all" ? null : lang, days), [lang, days], "fiesta-rounds");
  const res = useMemo(() => computeFiestaRounds(data ?? [], only || undefined), [data, only]);
  if (!data) return <Status loading={loading} error={error} />;

  const { total } = res;
  const color = MODE_COLORS.fiesta;
  const refused = res.whys.reduce((n, w) => n + w.n, 0);
  const none = t(total.rounds ? "admin.fiesta.noneOfThese" : "admin.fiesta.noneRounds");
  return (
    <>
      <p className="adm-note">{t("admin.fiesta.roundsNote")}</p>
      <div className="adm-row">
        <Select
          label={t("admin.fiesta.everyGame")}
          value={only}
          options={res.games.map((g) => ({ key: g.game, label: names.game(g.game) })).sort((a, b) => a.label.localeCompare(b.label))}
          onChange={pick}
        />
      </div>
      <Kpis
        color={color}
        items={[
          { label: t("admin.fiesta.kpi.rounds"), value: f.n(total.rounds), sub: t("admin.fiesta.kpi.roundsSub", { count: total.games }) },
          { label: t("admin.fiesta.kpi.failed"), value: f.pct(total.failed, total.rounds), sub: t("admin.fiesta.kpi.failedSub") },
          { label: t("admin.fiesta.kpi.refused"), value: f.pct(total.refused, total.tries), sub: t("admin.fiesta.kpi.refusedSub", { n: f.n(total.tries) }) },
          { label: t("admin.fiesta.kpi.idle"), value: f.pct(total.idle, total.seats), sub: t("admin.fiesta.kpi.idleSub") },
          { label: t("admin.fiesta.kpi.firstTry"), value: total.firstSec === null ? "–" : `${f.n(total.firstSec, 1)} s`, sub: t("admin.fiesta.kpi.timeSub") },
        ]}
      />
      {!only && (
        <Panel title={t("admin.fiesta.byGame")} hint={t("admin.fiesta.hint.byGame")}>
          <Table
            rows={res.games}
            rowKey={(g) => g.game}
            initialSort={{ key: "failed", desc: true }}
            empty={none}
            columns={[
              {
                key: "game",
                label: t("admin.fiesta.c.game"),
                align: "left",
                value: (g) => names.game(g.game),
                render: (g) => (
                  <button type="button" className="adm-row-open" onClick={() => pick(g.game)}>
                    {names.game(g.game)}
                  </button>
                ),
              },
              { key: "rounds", label: t("admin.page.c.rounds"), value: (g) => g.rounds },
              { key: "failed", label: t("admin.fiesta.c.failed"), value: (g) => g.failed / Math.max(1, g.rounds), render: (g) => <Rate a={g.failed} b={g.rounds} color={color} /> },
              { key: "tries", label: t("admin.fiesta.c.tries"), value: (g) => g.tries / Math.max(1, g.seats), render: (g) => f.n(g.tries / Math.max(1, g.seats), 1) },
              { key: "refused", label: t("admin.fiesta.c.refused"), value: (g) => (g.tries ? g.refused / g.tries : -1), render: (g) => <Rate a={g.refused} b={g.tries} color={color} /> },
              { key: "why", label: t("admin.fiesta.c.why"), align: "left", value: (g) => (g.why ? names.why(g.why) : null) },
              { key: "idle", label: t("admin.fiesta.c.idle"), value: (g) => g.idle / Math.max(1, g.seats), render: (g) => <Rate a={g.idle} b={g.seats} color={color} /> },
              { key: "first", label: t("admin.fiesta.c.firstTry"), value: (g) => g.firstSec, render: (g) => (g.firstSec === null ? "–" : `${f.n(g.firstSec, 1)} s`) },
            ]}
          />
        </Panel>
      )}
      <div className="adm-grid2">
        <Panel title={t("admin.fiesta.refusedWords")} hint={t("admin.fiesta.hint.refusedWords")}>
          <Table
            rows={res.words}
            rowKey={(w) => `${w.language}|${w.word}|${w.why}`}
            to={(w) => (w.party ? gameHref(w.party) : null)}
            limit={15}
            empty={none}
            columns={[
              { key: "word", label: t("admin.page.c.word"), align: "left", value: (w) => w.word },
              { key: "people", label: t("admin.page.c.people"), value: (w) => w.people },
              { key: "n", label: t("admin.fiesta.c.times"), value: (w) => w.n },
              { key: "why", label: t("admin.fiesta.c.why"), align: "left", value: (w) => names.why(w.why) },
              { key: "games", label: t("admin.fiesta.c.game"), align: "left", value: (w) => w.games.map(names.game).join(", ") },
            ]}
          />
        </Panel>
        <Panel title={t("admin.fiesta.whys")} hint={t("admin.fiesta.hint.whys")}>
          <HBars color={color} rows={res.whys.map((w) => ({ label: names.why(w.key), value: w.n, sub: f.pct(w.n, refused) }))} empty={none} />
        </Panel>
      </div>
      <Panel title={t("admin.fiesta.lost")} hint={t("admin.fiesta.hint.lost")}>
        <Table<LostRound>
          rows={res.lost}
          rowKey={(_r, i) => i}
          limit={15}
          empty={none}
          detail={(l) => () => (
            <>
              <RoundTries game={l.game} round={l.round} />
              {l.party && (
                <p className="adm-foot">
                  <a href={gameHref(l.party)}>{t("admin.fiesta.seeParty")} →</a>
                </p>
              )}
            </>
          )}
          columns={[
            { key: "game", label: t("admin.fiesta.c.game"), align: "left", value: (l) => names.game(l.game) },
            { key: "w", label: t("admin.fiesta.shown"), align: "left", value: (l) => (l.round.w ?? []).join(" · "), render: (l) => <span className="adm-shown">{(l.round.w ?? []).join(" · ") || "–"}</span> },
            { key: "players", label: t("admin.page.c.playersN"), value: (l) => l.players },
            { key: "tries", label: t("admin.fiesta.c.tries"), value: (l) => l.tries / Math.max(1, l.players), render: (l) => f.n(l.tries / Math.max(1, l.players), 1) },
            { key: "ms", label: t("admin.page.c.time"), value: (l) => l.round.ms, render: (l) => f.ms(l.round.ms) },
            { key: "at", label: t("admin.page.c.date"), value: (l) => l.at, render: (l) => f.dateTime(l.at) },
          ]}
        />
      </Panel>
    </>
  );
}
