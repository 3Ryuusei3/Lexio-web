/**
 * BABEL: what the runs say (admin_game_info + domain/babelInsights): cards
 * picked and how runs with them end, families, elite paths, the shop and
 * Tragaperras, events, bosses, strategy picks and where runs end.
 */
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { computeBabelInsights } from "../domain/babelInsights";
import { getGameInfo } from "../services/admin";
import { useFmt, useLoad } from "./hooks";
import { Choice, Kpis, Panel, Status, Table } from "./ui";

type Tab = "cards" | "families" | "paths" | "shop" | "events" | "bosses" | "ends";
const TABS: Tab[] = ["cards", "families", "paths", "shop", "events", "bosses", "ends"];

const Rate = ({ a, b }: { a: number; b: number }) => {
  const v = b ? a / b : 0;
  return b ? (
    <span className="adm-rate">
      <i style={{ width: `${v * 100}%` }} />
      {Math.round(v * 100)}%
    </span>
  ) : (
    <>–</>
  );
};

export default function Babel() {
  const { t } = useTranslation();
  const f = useFmt();
  const [language, setLanguage] = useState<"es" | "en">("es");
  const [days, setDays] = useState(90);
  const [diff, setDiff] = useState("all");
  const [players, setPlayers] = useState<"all" | "single" | "multi">("all");
  const [tab, setTab] = useState<Tab>("cards");
  const { data, loading, error } = useLoad(() => getGameInfo(language, days), [language, days]);

  const diffs = useMemo(() => [...new Set((data?.babel ?? []).map((r) => r.diff))].sort(), [data]);
  const res = useMemo(
    () =>
      computeBabelInsights(
        (data?.babel ?? []).filter((r) => (diff === "all" || r.diff === diff) && (players === "all" || r.players === players)),
      ),
    [data, diff, players],
  );
  const card = (id: string) => t(`babel.cards.${id}.name`, { defaultValue: id });
  const item = (id: string) => (id === "card" ? t("admin.babel.cardItem") : t(`babel.shop.items.${id}.name`, { defaultValue: id }));
  const event = (id: string) => t(`babel.event.${id}.name`, { defaultValue: id });
  const family = (id: string) => t(`babel.families.${id}`, { defaultValue: id });
  const boss = (id: string) => t(`babel.bosses.${id}.name`, { defaultValue: id });
  const winPct = res.runs ? res.wins / res.runs : 0;

  return (
    <>
      <p className="adm-note">{t("admin.babel.note")}</p>
      <div className="adm-toolbar">
        <Choice value={language} options={[{ key: "es", label: "ES" }, { key: "en", label: "EN" }]} onChange={setLanguage} />
        <Choice value={days} options={[7, 30, 90, 365].map((d) => ({ key: d, label: t("admin.page.days", { n: d }) }))} onChange={setDays} />
        <Choice value={diff} options={[{ key: "all", label: t("admin.page.all") }, ...diffs.map((d) => ({ key: d, label: t(`difficulties.short.${d}`, { defaultValue: d }) }))]} onChange={setDiff} />
        <Choice
          value={players}
          options={[
            { key: "all" as const, label: t("admin.page.all") },
            { key: "single" as const, label: t("admin.babel.solo") },
            { key: "multi" as const, label: t("admin.babel.group") },
          ]}
          onChange={setPlayers}
        />
      </div>
      <Status loading={loading && !data} error={error} />
      {data && (
        <>
          <Kpis
            items={[
              { label: t("admin.babel.kpi.runs"), value: f.n(res.runs), sub: t("admin.babel.kpi.left", { n: res.abandoned }) },
              { label: t("admin.babel.kpi.won"), value: `${Math.round(winPct * 100)}%`, sub: f.n(res.wins) },
              { label: t("admin.babel.kpi.floor"), value: f.n(res.avgLevel, 1) },
              {
                label: t("admin.babel.kpi.jackpot"),
                value: res.jackpot.plays ? f.n(res.jackpot.won / res.jackpot.plays, 1) : "–",
                sub: t("admin.babel.kpi.jackpotSub", { plays: res.jackpot.plays, net: res.jackpot.won - res.jackpot.paid }),
              },
            ]}
          />
          <div className="adm-toolbar">
            <Choice value={tab} options={TABS.map((k) => ({ key: k, label: t(`admin.babel.tabs.${k}`) }))} onChange={setTab} />
          </div>

          {tab === "cards" && (
            <Panel title={t("admin.babel.tabs.cards")} hint={t("admin.babel.hint.cards", { pct: Math.round(winPct * 100), floor: f.n(res.avgLevel, 1) })}>
              <Table
                rows={res.cards}
                rowKey={(c) => c.id}
                limit={200}
                initialSort={{ key: "picked", desc: true }}
                columns={[
                  { key: "name", label: t("admin.babel.c.card"), align: "left", value: (c) => card(c.id) },
                  { key: "kind", label: t("admin.babel.c.kind"), align: "left", value: (c) => t(`admin.babel.kind.${c.kind}`, { defaultValue: c.kind }) },
                  { key: "rarity", label: t("admin.babel.c.rarity"), align: "left", value: (c) => t(`admin.babel.rarity.${c.rarity}`, { defaultValue: c.rarity }) },
                  { key: "family", label: t("admin.babel.c.family"), align: "left", value: (c) => c.families.map(family).join(", ") },
                  { key: "offered", label: t("admin.babel.c.offered"), value: (c) => c.offered },
                  { key: "picked", label: t("admin.babel.c.picked"), value: (c) => c.picked },
                  { key: "pickRate", label: t("admin.babel.c.pickRate"), value: (c) => (c.offered ? c.picked / c.offered : -1), render: (c) => <Rate a={c.picked} b={c.offered} /> },
                  { key: "shop", label: t("admin.babel.c.shop"), value: (c) => c.shopOffered },
                  { key: "bought", label: t("admin.babel.c.bought"), value: (c) => c.bought },
                  { key: "runs", label: t("admin.babel.c.inHand"), value: (c) => c.runs },
                  { key: "wins", label: t("admin.babel.c.winRate"), value: (c) => (c.runs ? c.wins / c.runs : -1), render: (c) => <Rate a={c.wins} b={c.runs} /> },
                  { key: "level", label: t("admin.babel.c.avgFloor"), value: (c) => c.avgLevel, render: (c) => f.n(c.avgLevel, 1) },
                ]}
              />
            </Panel>
          )}

          {tab === "families" && (
            <Panel title={t("admin.babel.tabs.families")} hint={t("admin.babel.hint.families")}>
              <Table
                rows={res.families}
                rowKey={(x) => x.family}
                initialSort={{ key: "picked", desc: true }}
                columns={[
                  { key: "family", label: t("admin.babel.c.family"), align: "left", value: (x) => family(x.family) },
                  { key: "picked", label: t("admin.babel.c.picked"), value: (x) => x.picked },
                  { key: "led", label: t("admin.babel.c.led"), value: (x) => x.led },
                  { key: "wins", label: t("admin.babel.c.winRate"), value: (x) => (x.led ? x.wins / x.led : -1), render: (x) => <Rate a={x.wins} b={x.led} /> },
                  { key: "level", label: t("admin.babel.c.avgFloor"), value: (x) => x.avgLevel, render: (x) => f.n(x.avgLevel, 1) },
                ]}
              />
            </Panel>
          )}

          {tab === "paths" && (
            <Panel title={t("admin.babel.tabs.paths")} hint={t("admin.babel.hint.paths")}>
              <Table
                rows={res.paths}
                rowKey={(p) => p.floor}
                columns={[
                  { key: "floor", label: t("admin.babel.c.floor"), value: (p) => p.floor },
                  { key: "elite", label: t("admin.babel.c.elite"), value: (p) => p.elite },
                  { key: "normal", label: t("admin.babel.c.normal"), value: (p) => p.normal },
                  { key: "share", label: t("admin.babel.c.eliteShare"), value: (p) => p.elite / Math.max(1, p.elite + p.normal), render: (p) => <Rate a={p.elite} b={p.elite + p.normal} /> },
                  { key: "played", label: t("admin.babel.c.elitePlayed"), value: (p) => p.played },
                  { key: "passed", label: t("admin.babel.c.elitePassed"), value: (p) => (p.played ? p.passed / p.played : -1), render: (p) => <Rate a={p.passed} b={p.played} /> },
                ]}
              />
            </Panel>
          )}

          {tab === "shop" && (
            <>
              <Panel title={t("admin.babel.tabs.shop")} hint={t("admin.babel.hint.shop", { rerolls: res.rerolls.shop, coins: res.rerolls.shopCoins, amulet: res.rerolls.choice })}>
                <Table
                  rows={res.shop}
                  rowKey={(s) => s.key}
                  initialSort={{ key: "chosen", desc: true }}
                  columns={[
                    { key: "item", label: t("admin.babel.c.item"), align: "left", value: (s) => item(s.key) },
                    { key: "offered", label: t("admin.babel.c.offered"), value: (s) => s.offered },
                    { key: "chosen", label: t("admin.babel.c.bought"), value: (s) => s.chosen },
                    { key: "rate", label: t("admin.babel.c.buyRate"), value: (s) => (s.offered ? s.chosen / s.offered : -1), render: (s) => <Rate a={s.chosen} b={s.offered} /> },
                    { key: "price", label: t("admin.babel.c.avgPrice"), value: (s) => (s.chosen ? (s.spent ?? 0) / s.chosen : null), render: (s) => f.n(s.chosen ? (s.spent ?? 0) / s.chosen : null, 1) },
                  ]}
                />
              </Panel>
              <Panel title={t("admin.babel.jackpot")} hint={t("admin.babel.hint.jackpot", { plays: res.jackpot.plays, paid: res.jackpot.paid, won: res.jackpot.won })}>
                <Table
                  rows={res.jackpot.spread.map((n, coins) => ({ coins, n }))}
                  rowKey={(r) => r.coins}
                  columns={[
                    { key: "coins", label: t("admin.babel.c.coins"), value: (r) => r.coins },
                    { key: "n", label: t("admin.babel.c.times"), value: (r) => r.n },
                    { key: "share", label: "%", value: (r) => r.n, render: (r) => <Rate a={r.n} b={res.jackpot.plays} /> },
                  ]}
                />
              </Panel>
              <Panel title={t("admin.babel.chest")} hint={t("admin.babel.hint.chest", { opens: res.chest.opens, empty: res.chest.empty })}>
                <Table
                  rows={Object.entries(res.chest.cards).map(([id, n]) => ({ id, n }))}
                  rowKey={(r) => r.id}
                  empty={t("admin.babel.none")}
                  initialSort={{ key: "n", desc: true }}
                  columns={[
                    { key: "card", label: t("admin.babel.c.card"), align: "left", value: (r) => card(r.id) },
                    { key: "n", label: t("admin.babel.c.times"), value: (r) => r.n },
                  ]}
                />
              </Panel>
            </>
          )}

          {tab === "events" && (
            <>
              <Panel title={t("admin.babel.tabs.events")} hint={t("admin.babel.hint.events")}>
                <Table
                  rows={res.events}
                  rowKey={(e) => e.key}
                  initialSort={{ key: "chosen", desc: true }}
                  columns={[
                    { key: "event", label: t("admin.babel.c.reward"), align: "left", value: (e) => event(e.key) },
                    { key: "offered", label: t("admin.babel.c.offered"), value: (e) => e.offered },
                    { key: "chosen", label: t("admin.babel.c.picked"), value: (e) => e.chosen },
                    { key: "rate", label: t("admin.babel.c.pickRate"), value: (e) => (e.offered ? e.chosen / e.offered : -1), render: (e) => <Rate a={e.chosen} b={e.offered} /> },
                  ]}
                />
              </Panel>
              <Panel title={t("admin.babel.plans")} hint={t("admin.babel.hint.plans")}>
                <Table
                  rows={res.plans}
                  rowKey={(p) => `${p.card}|${p.pick}`}
                  empty={t("admin.babel.none")}
                  initialSort={{ key: "times", desc: true }}
                  columns={[
                    { key: "card", label: t("admin.babel.c.card"), align: "left", value: (p) => card(p.card) },
                    { key: "pick", label: t("admin.babel.c.pick"), align: "left", value: (p) => p.pick },
                    { key: "times", label: t("admin.babel.c.times"), value: (p) => p.times },
                  ]}
                />
              </Panel>
            </>
          )}

          {tab === "bosses" && (
            <Panel title={t("admin.babel.tabs.bosses")} hint={t("admin.babel.hint.bosses")}>
              <Table
                rows={res.bosses}
                rowKey={(b) => b.boss}
                initialSort={{ key: "reached", desc: true }}
                columns={[
                  { key: "boss", label: t("admin.babel.c.boss"), align: "left", value: (b) => boss(b.boss) },
                  { key: "reached", label: t("admin.babel.c.reached"), value: (b) => b.reached },
                  { key: "beaten", label: t("admin.babel.c.beaten"), value: (b) => (b.reached ? b.beaten / b.reached : -1), render: (b) => <Rate a={b.beaten} b={b.reached} /> },
                ]}
              />
            </Panel>
          )}

          {tab === "ends" && (
            <>
              <Panel title={t("admin.babel.tabs.ends")} hint={t("admin.babel.hint.ends")}>
                <Table
                  rows={res.ends}
                  rowKey={(e) => e.floor}
                  columns={[
                    { key: "floor", label: t("admin.babel.c.floor"), value: (e) => e.floor },
                    { key: "lost", label: t("admin.babel.c.lost"), value: (e) => e.lost },
                    { key: "won", label: t("admin.babel.c.won"), value: (e) => e.won },
                    { key: "left", label: t("admin.babel.c.left"), value: (e) => e.left },
                  ]}
                />
              </Panel>
              <Panel title={t("admin.babel.leftAt")}>
                <Table
                  rows={Object.entries(res.leftAt).map(([at, n]) => ({ at, n }))}
                  rowKey={(r) => r.at}
                  empty={t("admin.babel.none")}
                  initialSort={{ key: "n", desc: true }}
                  columns={[
                    { key: "at", label: t("admin.babel.c.screen"), align: "left", value: (r) => t(`admin.exits.screen.${r.at}`, { defaultValue: r.at }) },
                    { key: "n", label: t("admin.babel.c.times"), value: (r) => r.n },
                  ]}
                />
              </Panel>
            </>
          )}
        </>
      )}
    </>
  );
}
