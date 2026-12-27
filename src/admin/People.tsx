import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import {
  getAdminGame,
  getAdminGames,
  getAdminPlayer,
  getAdminPlayers,
  getFiestaParty,
  removeScore,
  renameUser,
  setAdminRole,
  type AdminGame,
  type AdminGameDetail,
  type GamesFilter,
  type PlayerRef,
} from "../services/admin";
import { fiestaGameRows, fiestaSeats, type SavedFiesta } from "../domain/fiestaHistory";
import type { FiestaRecord, FiestaRecordGame } from "../modes/fiesta/record";
import { babelFloorPoints, babelOf, roundPoints, roundWords, type AnyRound } from "../domain/gameRounds";
import { arcadeScoreRows, babelScoreRows, type PointsRow } from "../domain/scoreRows";
import useBoardWords from "../hooks/useBoardWords";
import { formatMultiplier } from "../atoms/BabelCard";
import type { RunTotals } from "../modes/arcade/run";
import type { ScoreBreakdown } from "../modes/babel/economy";
import type { GameInfo } from "../services/gameHistory";
import useAuthStore from "../store/useAuthStore";
import { sanitizePlayerName } from "../utils";
import { DIFFICULTIES, useFmt, useLoad } from "./hooks";
import { gameHref, MODES, modeHref, playerHref, setQuery, useParam, useRoute, type Query } from "./nav";
import type { RoomFacts } from "../domain/roomsInsights";
import { SECTION_COLORS } from "./icons";
import { RoundTries } from "./FiestaRounds";
import { Avatar, Choice, Confirm, Difficulty, Kpis, ModeName, MoreData, Panel, Select, Status, Table } from "./ui";

const STATES = ["all", "finished", "abandoned", "playing"] as const;

/** A search field: what's typed goes to the address a moment later */
function Search({ param, placeholder }: { param: string; placeholder: string }) {
  const [value, setValue] = useParam<string>(param, "");
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  useEffect(() => {
    if (text.trim() === value) return;
    const id = window.setTimeout(() => setValue(text.trim()), 300);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  return (
    <input
      className="adm-input"
      type="search"
      value={text}
      placeholder={placeholder}
      aria-label={placeholder}
      onChange={(e) => setText(e.target.value.toUpperCase())}
      autoComplete="off"
      spellCheck={false}
    />
  );
}

/** JUGADORES: accounts and guests, searched by name */
export function Players() {
  const { t } = useTranslation();
  const f = useFmt();
  const [q] = useParam<string>("q", "");
  const { data, loading, error } = useLoad(() => getAdminPlayers(q), [q], "players");

  return (
    <>
      <div className="adm-toolbar">
        <Search param="q" placeholder={t("admin.page.searchPlayer")} />
      </div>
      <Status loading={loading && !data} error={error} />
      {data && (
        <div className="adm-grid2">
          <Panel title={`${t("admin.page.k.accounts")} (${data.accounts.length})`}>
            <Table
              rows={data.accounts}
              rowKey={(a) => a.id}
              to={(a) => playerHref({ user: a.id })}
              initialSort={{ key: "last", desc: true }}
              columns={[
                { key: "name", label: t("admin.page.c.name"), align: "left", value: (a) => a.name, render: (a) => <><Avatar name={a.name} />{a.name}{a.admin && <span className="adm-tag">admin</span>}</> },
                { key: "games", label: t("admin.page.c.games"), value: (a) => a.games },
                { key: "created", label: t("admin.page.c.created"), value: (a) => a.created_at, render: (a) => f.date(a.created_at) },
                { key: "last", label: t("admin.page.c.last"), value: (a) => a.last ?? null, render: (a) => f.dateTime(a.last) },
              ]}
            />
          </Panel>
          <Panel title={`${t("admin.page.k.guests")} (${data.guests.length})`}>
            <Table
              rows={data.guests}
              rowKey={(g) => g.device}
              to={(g) => playerHref({ device: g.device })}
              initialSort={{ key: "last", desc: true }}
              columns={[
                { key: "name", label: t("admin.page.c.name"), align: "left", value: (g) => g.name, render: (g) => <><Avatar name={g.name} />{g.name}</> },
                { key: "device", label: t("admin.page.c.device"), align: "left", value: (g) => g.device.slice(0, 8) },
                { key: "games", label: t("admin.page.c.games"), value: (g) => g.games },
                { key: "last", label: t("admin.page.c.last"), value: (g) => g.last, render: (g) => f.dateTime(g.last) },
              ]}
            />
          </Panel>
        </div>
      )}
    </>
  );
}

const PAGE = 100;

/** A games table, everyone's or a player's, paged from the server. With
 *  `all` it's only the latest ones, and that's where the rest are */
export function GamesTable({
  refTo,
  title,
  filter,
  limit = PAGE,
  all,
  actions,
}: {
  refTo?: PlayerRef;
  title: string;
  filter?: GamesFilter & { mode?: string };
  limit?: number;
  all?: string;
  actions?: ReactNode;
}) {
  const { t } = useTranslation();
  const f = useFmt();
  const [games, setGames] = useState<AdminGame[] | null>(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string>();
  // (what it's asked with, whatever object it comes in)
  const asked = JSON.stringify({ ref: refTo, filter });

  const load = useCallback(
    async (before: AdminGame | null, wanted: () => boolean = () => true) => {
      const { ref, filter: { mode, ...rest } = {} } = JSON.parse(asked) as { ref?: PlayerRef; filter?: GamesFilter & { mode?: string } };
      setError(undefined);
      try {
        const page = await getAdminGames({ ref, mode, filter: rest, before, limit });
        if (!wanted()) return;
        setGames((prev) => (before && prev ? [...prev, ...page] : page));
        setMore(page.length === limit);
      } catch (e) {
        if (wanted()) setError(e instanceof Error ? e.message : String(e));
      }
    },
    [asked, limit],
  );
  useEffect(() => {
    // (an answer that arrives after picking something else: not this one's)
    let alive = true;
    setGames(null);
    setMore(false);
    void load(null, () => alive);
    return () => {
      alive = false;
    };
  }, [load]);

  const from = refTo && "user" in refTo ? refTo.user : undefined;
  // (no difficulty nor levels: its games)
  const fiesta = filter?.mode === "fiesta";
  return (
    <Panel
      title={`${title}${games && !all ? ` (${games.length}${more ? "+" : ""})` : ""}`}
      actions={all ? <a className="adm-link" href={all}>{t("admin.page.seeAll")} →</a> : actions}
    >
      <Status loading={games === null && !error} error={error} />
      {games && (
        <Table
          rows={games}
          rowKey={(g) => g.id}
          to={(g) => gameHref(g.id, { from })}
          empty={t("admin.page.noGames")}
          columns={[
            { key: "played", label: t("admin.page.c.lastPlayed"), align: "left", value: (g) => g.played_at ?? g.started_at, render: (g) => <PlayedAt game={g} /> },
            ...(refTo ? [] : [{ key: "name", label: t("admin.page.c.name"), align: "left" as const, value: (g: AdminGame) => g.name ?? "", render: (g: AdminGame) => <PlayerLink game={g} /> }]),
            ...(filter?.mode ? [] : [{ key: "mode", label: t("admin.page.c.mode"), align: "left" as const, value: (g: AdminGame) => g.mode, render: (g: AdminGame) => <ModeName mode={g.mode} /> }]),
            ...(fiesta ? [] : [{ key: "difficulty", label: t("admin.page.c.difficulty"), align: "left" as const, value: (g: AdminGame) => g.difficulty ?? "", render: (g: AdminGame) => <Difficulty d={g.difficulty} /> }]),
            { key: "lang", label: t("admin.page.c.lang"), align: "left", value: (g) => g.language.toUpperCase() },
            { key: "players", label: t("admin.page.c.playersN"), value: (g) => g.players },
            { key: "state", label: t("admin.page.c.state"), align: "left", value: (g) => g.state, render: (g) => <GameState game={g} /> },
            fiesta
              ? { key: "rounds", label: t("admin.fiesta.c.games"), value: (g) => g.rounds || null }
              : { key: "level", label: t("admin.page.c.level"), value: (g) => g.level || null },
            { key: "score", label: t("admin.page.c.score"), value: (g) => g.my_score ?? g.score, render: (g) => f.n(g.my_score ?? g.score) },
            { key: "ms", label: t("admin.page.c.time"), value: (g) => g.duration_ms ?? null, render: (g) => f.ms(g.duration_ms) },
          ]}
        />
      )}
      {more && !all && (
        <button type="button" className="adm-btn adm-more" onClick={() => void load(games?.[games.length - 1] ?? null)}>
          {t("admin.page.loadMore")}
        </button>
      )}
    </Panel>
  );
}

/** Who played it, leading to their page (a room has nobody in particular) */
function PlayerLink({ game: g }: { game: Pick<AdminGame, "name" | "user_id" | "device_id"> }) {
  const label = `${g.name ?? "–"}${g.user_id ? " ✓" : ""}`;
  if (!g.user_id && !g.device_id) return <>{label}</>;
  return <a href={playerHref(g.user_id ? { user: g.user_id } : { device: g.device_id! })}>{label}</a>;
}

/** The last time it was played and, if it comes from another day, since when
 *  and what was played of it that last day */
function PlayedAt({ game: g }: { game: AdminGame }) {
  const { t } = useTranslation();
  const f = useFmt();
  const played = g.played_at ?? g.started_at;
  // (the days are the server's, in Madrid)
  const rounds = g.days?.[new Date(played).toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" })];
  return (
    <>
      {f.dateTime(played)}
      {f.date(played) !== f.date(g.started_at) && (
        <small className="adm-since">
          <span>{t("admin.page.since", { date: f.date(g.started_at) })}</span>{" "}
          {rounds ? <span>{t("admin.page.thatDay", { count: rounds })}</span> : null}
        </small>
      )}
    </>
  );
}

function GameState({ game: g }: { game: Pick<AdminGame, "state"> & { removed?: boolean; saved?: boolean } }) {
  const { t } = useTranslation();
  return (
    <span className={`adm-state is-${g.state}`}>
      {t(`admin.state.${g.state}`)}
      {g.saved ? ` · ${t("admin.page.savedTag")}` : ""}
      {g.removed ? ` · ${t("admin.page.removedTag")}` : ""}
    </span>
  );
}

/** The games' filters in the address: always at hand, and the ones a number
 *  brings (a day, an hour, a mini-game…), as something to take off */
const PICKED = ["day", "days", "last", "weekday", "hour", "platform", "who", "build", "level", "seats", "game", "list", "choose", "count", "mod", "leftAfter", "leftIn", "roomEnd", "roomAt"] as const;

/** What games.data has to have: how a room ended, and in a FIESTA a
 *  mini-game, a list, a twist… */
const dataWith = (q: Query) => {
  const room = q.roomEnd || q.roomAt ? { ...(q.roomEnd ? { end: q.roomEnd } : {}), ...(q.roomAt ? { at: q.roomAt } : {}) } : null;
  const fiesta = fiestaWith(q);
  return room || fiesta ? { ...(room ? { room } : {}), ...(fiesta ? { fiesta } : {}) } : undefined;
};
const fiestaWith = (q: Query) => {
  const f: Record<string, unknown> = {};
  const games = [...(q.game ? [{ g: q.game }] : []), ...(q.mod ? [{ mod: q.mod }] : [])];
  if (games.length) f.games = games;
  if (q.list) f.list = q.list;
  if (q.choose) f.choose = q.choose;
  if (q.count) f.count = Number(q.count);
  if (q.leftAfter || q.leftIn) {
    f.at = { ...(q.leftAfter ? { n: Number(q.leftAfter) } : {}), ...(q.leftIn ? { g: q.leftIn } : {}) };
  }
  return Object.keys(f).length ? f : null;
};

const filterOf = (q: Query): GamesFilter & { mode?: string } => ({
  mode: q.mode,
  state: q.state,
  difficulty: q.difficulty,
  language: q.language,
  players: q.players,
  who: q.who,
  platform: q.platform,
  build: q.build,
  level: q.level,
  days: q.days,
  last: q.last,
  day: q.day,
  hour: q.hour,
  weekday: q.weekday,
  name: q.name,
  seats: q.seats,
  has: dataWith(q),
});

/** PARTIDAS: every game, filtered */
export function GamesPage() {
  const { t } = useTranslation();
  const f = useFmt();
  const { q } = useRoute();
  const label = (k: (typeof PICKED)[number], v: string): string => {
    switch (k) {
      case "day":
        return f.day(v);
      case "days":
      case "last":
        return t("admin.nav.lastDays", { n: v });
      case "weekday":
        return t("admin.page.weekdays").split(",")[Number(v) - 1] ?? v;
      case "hour":
        return `${v}h`;
      case "platform":
        return t(`admin.platform.${v}`, { defaultValue: v });
      case "who":
        return t(`admin.page.kind.${v}`, { defaultValue: v });
      case "seats":
        return t("admin.page.playersN", { n: v });
      case "game":
        return t(`fiesta.games.${v}.name`, { defaultValue: v });
      case "list":
      case "choose":
        return t(`fiesta.room.${k}s.${v}`, { defaultValue: v });
      case "count":
        return t("admin.fiesta.gamesN", { count: Number(v) });
      case "mod":
        return t(`fiesta.mod.${v}.name`, { defaultValue: v });
      case "leftAfter":
        return t("admin.fiesta.leftWhen", { count: Number(v) });
      case "leftIn":
        return `${t("admin.page.c.leftAt")} ${t(`fiesta.games.${v}.name`, { defaultValue: v })}`;
      case "roomEnd":
        return t(`admin.rooms.end.${v}`, { defaultValue: v });
      case "roomAt":
        return `${t("admin.page.c.leftAt")} ${t(`admin.exits.screen.${v}`, { defaultValue: v })}`;
      default:
        return `${t(`admin.page.c.${k}`)} ${v}`;
    }
  };
  const pick = (key: string, options: { key: string; label: string }[]) => (
    <Select key={key} label={t(`admin.page.c.${key}`)} value={q[key] ?? ""} options={options} onChange={(v) => setQuery({ [key]: v })} />
  );
  const picked = PICKED.filter((k) => q[k]);
  return (
    <>
      <div className="adm-toolbar">
        <Search param="name" placeholder={t("admin.page.searchGame")} />
        {pick("mode", MODES.map((m) => ({ key: m, label: t(`admin.modes.${m}`) })))}
        {pick("state", STATES.slice(1).map((s) => ({ key: s, label: t(`admin.state.${s}`) })))}
        {pick("difficulty", DIFFICULTIES.map((d) => ({ key: d, label: f.difficulty(d) })))}
        {pick("language", ["es", "en"].map((l) => ({ key: l, label: l.toUpperCase() })))}
        {pick("players", ["single", "multi"].map((p) => ({ key: p, label: t(`admin.page.players.${p}`) })))}
      </div>
      {picked.length > 0 && (
        <div className="adm-toolbar">
          {picked.map((k) => (
            <button key={k} type="button" className="adm-chip" onClick={() => setQuery({ [k]: null })} aria-label={t("admin.nav.takeOff", { name: label(k, q[k]) })}>
              {label(k, q[k])} <span aria-hidden="true">✕</span>
            </button>
          ))}
        </div>
      )}
      <GamesTable title={t("admin.page.games")} filter={filterOf(q)} />
    </>
  );
}

/** One player: facts, numbers by mode, actions, their games */
export function PlayerDetail({ refTo }: { refTo: PlayerRef }) {
  const { t } = useTranslation();
  const f = useFmt();
  const myId = useAuthStore((s) => s.user?.id);
  const { data: p, loading, error, reload } = useLoad(() => getAdminPlayer(refTo), [JSON.stringify(refTo)]);
  const [name, setName] = useState("");
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const isAccount = "user" in refTo;
  const [mode, setMode] = useParam<string>("mode", "all");
  const [state, setState] = useParam<(typeof STATES)[number]>("state", "all");

  const fail = (e: unknown) => {
    const code = e instanceof Error ? e.message : "";
    const known = ["name_taken", "name_invalid", "name_reserved", "last admin"].find((k) => code.includes(k));
    setMsg({ text: t(`admin.errors.${known ? known.replace(" ", "_") : "generic"}`), ok: false });
  };

  if (!p) return <Status loading={loading} error={error ?? (loading ? undefined : t("admin.page.notFound"))} />;
  const totals = p.modes.reduce(
    (a, m) => ({ games: a.games + m.games, finished: a.finished + m.finished, ms: a.ms + m.duration_ms }),
    { games: 0, finished: 0, ms: 0 },
  );

  return (
    <>
      <h2 className="adm-h1">
        <Avatar name={p.name} />
        {p.name || "—"} {isAccount ? "✓" : ""}
        {p.admin && <span className="adm-tag">admin</span>}
        <small>{isAccount ? refTo.user : refTo.device}</small>
      </h2>
      <Kpis
        color={SECTION_COLORS.player}
        items={[
          { label: t("admin.page.c.games"), value: f.n(totals.games) },
          { label: t("admin.page.c.finished"), value: f.pct(totals.finished, totals.games) },
          { label: t("admin.page.c.totalTime"), value: f.ms(totals.ms) },
          { label: t("admin.page.c.last"), value: f.date(p.modes.reduce<string | null>((m, x) => (!m || (x.last && x.last > m) ? x.last : m), null)) },
        ]}
      />

      <div className="adm-grid2">
        <Panel title={t("admin.page.byMode")} hint={t("admin.page.playerModesHint")}>
          <Table
            rows={p.modes}
            rowKey={(m) => m.mode}
            to={(m) => `${playerHref(refTo)}?mode=${m.mode}`}
            columns={[
              { key: "mode", label: t("admin.page.c.mode"), align: "left", value: (m) => m.mode, render: (m) => <ModeName mode={m.mode} /> },
              { key: "games", label: t("admin.page.c.games"), value: (m) => m.games },
              { key: "finished", label: t("admin.page.c.finished"), value: (m) => m.finished },
              { key: "best", label: t("admin.page.c.best"), value: (m) => m.best ?? 0 },
              { key: "ms", label: t("admin.page.c.totalTime"), value: (m) => m.duration_ms, render: (m) => f.ms(m.duration_ms) },
              { key: "last", label: t("admin.page.c.last"), value: (m) => m.last, render: (m) => f.date(m.last) },
            ]}
          />
        </Panel>
        <Panel title={t("admin.page.fields")}>
          <dl className="adm-facts">
            {(
              [
                [isAccount ? t("admin.page.c.created") : t("admin.page.c.firstGame"), f.dateTime(isAccount ? p.created_at : p.first)],
                ...(isAccount
                  ? [
                      [t("admin.page.c.lastSignIn"), f.dateTime(p.last_sign_in)],
                      [t("admin.page.c.login"), (p.providers ?? []).join(" + ") || "–"],
                      [t("admin.page.c.devices"), f.n(p.devices ?? 0)],
                      [t("admin.page.c.language"), `${(p.language ?? "–").toUpperCase()} / ${(p.word_language ?? p.language ?? "–").toUpperCase()}`],
                    ]
                  : [[t("admin.page.c.names"), (p.names ?? []).join(", ") || "–"]]),
                [t("admin.page.c.platform"), (p.platforms ?? []).map((x) => t(`admin.platform.${x}`, { defaultValue: x })).join(", ") || "–"],
                ...(p.clans?.length ? [[t("admin.page.c.clans"), p.clans.join(", ")]] : []),
              ] as [string, string][]
            ).map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          {isAccount && (
            <>
              <h3 className="adm-h3">{t("admin.page.actions")}</h3>
            <form
              className="adm-row"
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  const n = await renameUser(refTo.user, name);
                  setMsg({ text: t("admin.player.renamed", { name: n }), ok: true });
                  setName("");
                  reload();
                } catch (err) {
                  fail(err);
                }
              }}
            >
              <input
                className="adm-input"
                value={name}
                maxLength={12}
                placeholder={t("admin.player.newName")}
                onChange={(e) => setName(sanitizePlayerName(e.target.value))}
              />
              <button type="submit" className="adm-btn" disabled={name.trim().length < 3}>
                {t("admin.player.rename")}
              </button>
            </form>
            <div className="adm-row">
              <Confirm
                label={p.admin ? t("admin.player.unmakeAdmin") : t("admin.player.makeAdmin")}
                confirm={t("admin.sure")}
                disabled={!!p.admin && refTo.user === myId}
                onConfirm={async () => {
                  try {
                    await setAdminRole(refTo.user, !p.admin);
                    reload();
                  } catch (err) {
                    fail(err);
                  }
                }}
              />
            </div>
              {msg && <p className={msg.ok ? "adm-ok" : "adm-error"}>{msg.text}</p>}
            </>
          )}
        </Panel>
      </div>

      <GamesTable
        refTo={refTo}
        title={t("admin.page.games")}
        filter={{ mode: mode === "all" ? undefined : mode, state: state === "all" ? undefined : state }}
        actions={
          <>
            <Choice value={mode} options={["all", ...MODES].map((m) => ({ key: m, label: m === "all" ? t("admin.page.all") : t(`admin.modes.${m}`) }))} onChange={setMode} />
            <Choice value={state} options={STATES.map((s) => ({ key: s, label: s === "all" ? t("admin.page.all") : t(`admin.state.${s}`) }))} onChange={setState} />
          </>
        }
      />
    </>
  );
}

/** A game played on several days: its rounds on each (the ones before the
 *  first day kept, together) */
function ByDay({ days, rounds }: { days: Record<string, number>; rounds: number }) {
  const { t } = useTranslation();
  const f = useFmt();
  const list = Object.entries(days).sort(([a], [b]) => a.localeCompare(b));
  const before = rounds - list.reduce((sum, [, n]) => sum + n, 0);
  return (
    <>{[...(before > 0 ? [`${t("admin.page.before")}:\u00a0${f.n(before)}`] : []), ...list.map(([d, n]) => `${f.day(d)}:\u00a0${f.n(n)}`)].join(" · ")}</>
  );
}

/** One game whole: every field, its players, its rounds with words */
/** (`from`: the account it was opened from) */
export function GameDetail({ id, from }: { id: number; from?: string }) {
  const { t } = useTranslation();
  const f = useFmt();
  const { data: g, loading, error, reload } = useLoad(() => getAdminGame(id), [id]);
  const [msg, setMsg] = useState<string | null>(null);
  if (!g) return <Status loading={loading} error={error ?? (loading ? undefined : t("admin.page.notFound"))} />;

  const mySeat = from ? g.seats?.find((s) => s.user_id === from)?.seat : undefined;
  const rounds = (g.data?.rounds ?? []) as AnyRound[];

  const exit = (g.data as { info?: GameInfo } | undefined)?.info?.exit;
  const room = (g.data as { room?: RoomFacts } | undefined)?.room;
  const facts: [string, ReactNode][] = [
    [t("admin.page.c.mode"), <><a href={modeHref(g.mode)}><ModeName mode={g.mode} /></a>{g.difficulty ? ` · ${f.difficulty(g.difficulty)}` : ""} · {g.language.toUpperCase()}</>],
    [t("admin.page.c.state"), <GameState game={g} />],
    ...(exit ? [[t("admin.page.c.leftAt"), `${t(`admin.exits.screen.${exit.screen}`, { defaultValue: exit.screen })}${exit.away ? ` · ${t("admin.exits.away")}` : ""}`] as [string, string]] : []),
    [t("admin.page.c.name"), <PlayerLink game={g} />],
    [t("admin.page.c.score"), f.n(g.score)],
    ...(g.mode === "fiesta"
      ? ([[t("admin.fiesta.c.games"), f.n(g.rounds)]] as [string, string][])
      : ([
          [t("admin.page.c.level"), f.n(g.level)],
          [t("admin.page.c.rounds"), `${g.rounds} (${t("admin.page.perfects", { n: g.perfects })})`],
        ] as [string, string][])),
    ...(g.mode === "babel" ? [[t("admin.page.c.won"), g.won ? "✓" : "–"] as [string, string]] : []),
    [t("admin.page.c.time"), f.ms(g.duration_ms)],
    [t("admin.page.c.started"), f.dateTime(g.started_at)],
    [t("admin.page.c.updated"), f.dateTime(g.updated_at)],
    ...(g.data?.days ? [[t("admin.page.c.byDay"), <ByDay days={g.data.days} rounds={g.rounds} />] as [string, ReactNode]] : []),
    ...(g.room ? [[t("admin.page.c.room"), `${g.room} · ${t("admin.page.playersN", { n: g.players })}`] as [string, string]] : []),
    ...(room
      ? ([
          [t("admin.rooms.c.end"), `${t(`admin.rooms.end.${room.end}`)}${room.at ? ` · ${t(`admin.exits.screen.${room.at}`)}` : ""}`],
          [t("admin.rooms.c.wait"), f.ms(room.wait)],
          ...(room.late ? [[t("admin.rooms.c.late"), f.n(room.late)]] : []),
          ...(room.left ? [[t("admin.rooms.c.left"), f.n(room.left)]] : []),
        ] as [string, string][])
      : []),
    ...(g.challenge ? [[t("admin.page.c.challenge"), `#${g.challenge}`] as [string, string]] : []),
    [t("admin.page.c.platform"), g.platform ? t(`admin.platform.${g.platform}`, { defaultValue: g.platform }) : "–"],
    [t("admin.page.c.build"), g.build?.slice(0, 7) ?? "–"],
    [t("admin.page.c.source"), g.source ?? "–"],
    [t("admin.page.c.device"), g.device_id ?? "–"],
    ["ID", String(g.id)],
  ];

  return (
    <>
      <h2 className="adm-h1">
        <span>
          <ModeName mode={g.mode} /> #{g.id}
        </span>
        <small>{f.dateTime(g.started_at)}</small>
      </h2>
      <div className="adm-grid2">
        <Panel title={t("admin.page.fields")}>
          <dl className="adm-facts">
            {facts.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          {g.data?.removed && (
            <p className="adm-error">
              {t("admin.game.removed", { score: f.n(g.data.removed.score), date: f.dateTime(g.data.removed.at) })}
            </p>
          )}
          {g.removable && (
            <div className="adm-row">
              <Confirm
                danger
                label={t("admin.game.remove")}
                confirm={t("admin.game.removeSure")}
                onConfirm={async () => {
                  try {
                    setMsg((await removeScore(g.id)) ? t("admin.game.removedOk") : t("admin.errors.generic"));
                    reload();
                  } catch {
                    setMsg(t("admin.errors.generic"));
                  }
                }}
              />
            </div>
          )}
          {msg && <p className="adm-ok">{msg}</p>}
        </Panel>
        {g.seats && g.seats.length > 0 && (
          <Panel title={t("admin.page.seats")}>
            <Table
              rows={g.seats}
              rowKey={(s) => s.seat}
              initialSort={{ key: "place" }}
              to={(s) => (s.user_id ? playerHref({ user: s.user_id }) : null)}
              columns={[
                { key: "place", label: t("admin.page.c.place"), value: (s) => s.place ?? null },
                { key: "name", label: t("admin.page.c.name"), align: "left", value: (s) => s.name ?? "", render: (s) => <><Avatar name={s.name} />{s.name}{s.user_id ? " ✓" : ""}{s.host ? ` (${t("admin.page.host")})` : ""}</> },
                { key: "score", label: t("admin.page.c.score"), value: (s) => s.score },
                { key: "seat", label: t("admin.page.c.seat"), value: (s) => s.seat },
              ]}
            />
          </Panel>
        )}
      </div>
      {g.mode === "fiesta" && <FiestaGames game={g} />}
      <GamePoints game={g} />
      {rounds.length > 0 && <GameRounds game={g} rounds={rounds} seat={mySeat} />}
      {g.details && (
        <MoreData>
          <Panel title={t("admin.page.details")}>
            <pre className="adm-pre">{JSON.stringify(g.details, null, 2)}</pre>
          </Panel>
        </MoreData>
      )}
    </>
  );
}

/** BABEL's cards and floors: a finished run's, or what a left one sent */
const babelDetails = (g: AdminGameDetail) =>
  g.details ?? (g.data as { info?: { babel?: Record<string, unknown> } } | undefined)?.info?.babel;

/** INFINITO and BABEL, finished: where its points came from */
function GamePoints({ game: g }: { game: AdminGameDetail }) {
  const { t } = useTranslation();
  const f = useFmt();
  const breakdown = (g.details as { breakdown?: unknown } | undefined)?.breakdown;
  if (!breakdown || (g.mode !== "arcade" && g.mode !== "babel")) return null;
  const score = breakdown as ScoreBreakdown;
  const { cards, floors } = babelOf(g.details);
  const rows: PointsRow[] =
    g.mode === "babel"
      ? babelScoreRows({ score, results: floors, cards, coins: null }, t)
      : arcadeScoreRows(breakdown as Partial<RunTotals>, t);
  if (!rows.length) return null;
  return (
    <Panel title={t("admin.game.points")}>
      <ul className="adm-points">
        {rows.map((r) => (
          <li key={r.label}>
            <span>{r.label}</span>
            {r.detail && <small>{r.detail.toLowerCase()}</small>}
            <b>{f.n(r.value)}</b>
          </li>
        ))}
        {g.mode === "babel" && score.multiplier !== 1 && (
          <li>
            <span>{t("babel.summary.multiplier")}</span>
            <b>×{formatMultiplier(score.multiplier)}</b>
          </li>
        )}
        <li>
          <span>{t("admin.page.total")}</span>
          <b>{f.n(g.mode === "babel" ? score.total : g.score)}</b>
        </li>
      </ul>
    </Panel>
  );
}

/** A level's board whole: its words by length, the ones found lit up (with
 *  who found them, in a room) and what was typed that wasn't in it */
function RoundBoard({ game: g, round, seat }: { game: AdminGameDetail; round: AnyRound; seat?: number }) {
  const { t } = useTranslation();
  const { mine, others } = roundWords(round, seat);
  const found = useMemo(() => [...mine, ...others], [mine, others]);
  const words = useBoardWords({ word: round.w, difficulty: g.difficulty, language: g.language, found });
  if (!words) return <p className="adm-empty">{t("admin.page.loading")}</p>;
  const got = new Set(found.map((w) => w.toLowerCase()));
  const own = new Set(seat != null ? mine.map((w) => w.toLowerCase()) : []);
  const by = (word: string) =>
    "f" in round
      ? null
      : Object.entries(round.p ?? {})
          .filter(([, w]) => w.some((x) => x.toLowerCase() === word))
          .map(([s]) => g.seats?.find((x) => String(x.seat) === s)?.name ?? s)
          .join(", ");
  const wrong = "f" in round ? (round.x ?? []) : [];
  return (
    <dl className="adm-board">
      {[...new Set(words.map((w) => w.length))].map((n) => {
        const some = words.filter((w) => w.length === n);
        return (
          <div key={n}>
            <dt>
              {t("admin.game.letters", { n })}
              <small>{`${some.filter((w) => got.has(w)).length} / ${some.length}`}</small>
            </dt>
            <dd>
              {some.map((w) => (
                <span key={w} className={own.has(w) ? "is-found is-me" : got.has(w) ? "is-found" : ""}>
                  {w}
                  {got.has(w) && by(w) && <small>{by(w)}</small>}
                </span>
              ))}
            </dd>
          </div>
        );
      })}
      {wrong.length > 0 && (
        <div>
          <dt>
            {t("admin.fiesta.c.wrong")}
            <small>{wrong.length}</small>
          </dt>
          <dd>
            {wrong.map((w) => (
              <span key={w} className="is-wrong">
                {w.toLowerCase()}
              </span>
            ))}
          </dd>
        </div>
      )}
    </dl>
  );
}

/** Its levels (BABEL: floors), one a row; a tap unfolds its board under it */
function GameRounds({ game: g, rounds, seat }: { game: AdminGameDetail; rounds: AnyRound[]; seat?: number }) {
  const { t } = useTranslation();
  const f = useFmt();
  const { cards, floors } = babelOf(g.mode === "babel" ? babelDetails(g) : undefined);
  const floorPoints = babelFloorPoints(floors, cards);
  const label = (i: number) => {
    if (g.mode === "daily") return t("admin.modes.daily");
    if (g.mode !== "babel") return t("admin.game.level", { n: i + 1 });
    const floor = floors[i];
    if (floor?.boss) return t("admin.game.boss");
    if (floor?.bonus) return t("admin.game.bonus");
    return t("admin.game.floor", { n: floor?.floor ?? i + 1 });
  };
  const points = (i: number) => (floorPoints[i] ?? roundPoints(rounds[i], seat)) ?? null;
  const rows = rounds.map((r, i) => ({ r, i, w: roundWords(r, seat) }));
  return (
    <Panel title={`${t(g.mode === "babel" ? "admin.game.floors" : "admin.game.levels")} (${rounds.length})`} hint={t("admin.game.levelsHint")}>
      <Table
        rows={rows}
        rowKey={(x) => x.i}
        detail={(x) => (x.r.w ? () => <RoundBoard game={g} round={x.r} seat={seat} /> : null)}
        columns={[
          { key: "i", label: "#", value: (x) => x.i + 1 },
          { key: "level", label: t("admin.page.c.level"), align: "left", value: (x) => x.i, render: (x) => label(x.i) },
          { key: "w", label: t("admin.page.c.board"), align: "left", value: (x) => (x.r.w ?? "").toUpperCase() },
          {
            key: "found",
            label: t("admin.page.c.found"),
            value: (x) => x.w.mine.length + x.w.others.length,
            render: (x) => `${x.w.mine.length + x.w.others.length}${x.w.total != null ? ` / ${x.w.total}` : ""}`,
          },
          { key: "points", label: t("admin.page.c.score"), value: (x) => points(x.i), render: (x) => { const p = points(x.i); return p == null ? "–" : f.n(p); } },
          { key: "ms", label: t("admin.page.c.time"), value: (x) => x.r.e ?? null, render: (x) => f.ms(x.r.e) },
          { key: "miss", label: t("admin.fiesta.c.wrong"), value: (x) => ("f" in x.r && x.r.t ? (x.r.x?.length ?? 0) : null) },
          {
            key: "words",
            label: t("admin.page.c.words"),
            align: "left",
            value: () => null,
            render: ({ r }) =>
              "f" in r ? (
                <span className="adm-words">{r.f.join(" · ")}</span>
              ) : (
                <span className="adm-words">
                  {Object.entries(r.p ?? {}).map(([s, w]) => (
                    <span key={s} className={Number(s) === seat ? "is-me" : ""}>
                      <b>{g.seats?.find((x) => String(x.seat) === s)?.name ?? s}:</b> {w.join(" · ")}
                    </span>
                  ))}
                </span>
              ),
          },
        ]}
      />
    </Panel>
  );
}

/** For the order: a team's challenge made (1), half way or not; the others,
 *  the share of rounds somebody got right */
const made = (g: FiestaRecordGame) =>
  g.lv ? { full: 1, half: 0.5, none: 0 }[g.lv] ?? null : g.r && g.r > 1 ? (g.ok ?? 0) / g.r : null;

/** How a game went. Together: whether the team made it (and its rounds, if
 *  several). Everyone for themselves: the rounds somebody got right */
function FiestaResult({ game: g }: { game: FiestaRecordGame }) {
  const { t } = useTranslation();
  const rounds = g.r && g.r > 1 ? t("admin.fiesta.roundsN", { n: g.ok ?? 0, of: g.r }) : null;
  if (!g.lv) return <>{rounds ?? "–"}</>;
  return (
    <span className={`adm-result is-${g.lv}`}>
      {t(`admin.fiesta.result.${g.lv}`)}
      {rounds && <small> · {rounds}</small>}
    </span>
  );
}

/** A FIESTA: how it was set up, and each game with who won it */
function FiestaGames({ game: g }: { game: AdminGameDetail }) {
  const { t } = useTranslation();
  const f = useFmt();
  const party = g.data?.fiesta as FiestaRecord | undefined;
  // (what was put in: none in the ones from before it was kept)
  const { data: details } = useLoad(() => getFiestaParty(g.id), [g.id], "fiesta-party");
  if (!party) return <p className="adm-note">{t("admin.fiesta.noData")}</p>;
  const name = (id: string) => t(`fiesta.games.${id}.name`, { defaultValue: id });
  const added = (o?: Record<string, number>) => Object.values(o ?? {}).reduce((n, v) => n + (Number(v) || 0), 0);
  const played = (Array.isArray(party.games) ? party.games : []).filter((x) => !!x?.g);
  const rows = fiestaGameRows(party as SavedFiesta, g.seats ?? []).map((r, i) => ({ ...r, i: i + 1, was: played[i] }));
  const seats = fiestaSeats(party as SavedFiesta, g.seats ?? []);
  const who = (id: string) => seats.get(Number(id))?.name ?? "?";
  const roundsOf = (i: number) => details?.find((d) => d.n === i - 1 && d.g === played[i - 1]?.g)?.data.r;
  const setup = [
    party.list && t(`fiesta.room.lists.${party.list}`, { defaultValue: party.list }),
    party.choose && t(`fiesta.room.chooses.${party.choose}`, { defaultValue: party.choose }),
    party.count != null && t("admin.fiesta.playedOf", { n: played.length, of: party.count }),
    party.emojis ? t("admin.fiesta.emojisN", { n: party.emojis }) : null,
    party.phones ? t("admin.fiesta.noTv") : null,
    party.again?.length ? t("admin.fiesta.againN", { count: party.again.length }) : null,
    party.gone ? t("admin.fiesta.goneN", { count: party.gone }) : null,
  ].filter(Boolean);
  return (
    <Panel title={t("admin.fiesta.tabs.minigames")} hint={setup.join(" · ")}>
      {party.at && (
        <p className="adm-note">
          {t("admin.fiesta.leftWhen", { count: party.at.n })}
          {party.at.g ? ` · ${name(party.at.g)}` : ""}
        </p>
      )}
      {party.early && (
        <p className="adm-note">
          {t("admin.fiesta.early")}
          {party.cut ? ` · ${name(party.cut.g)}` : ""}
        </p>
      )}
      {!!party.off?.length && <p className="adm-note">{t("admin.fiesta.offList", { list: party.off.map(name).join(" · ") })}</p>}
      <Table
        rows={rows}
        rowKey={(r) => r.i}
        detail={(r) => {
          const rounds = roundsOf(r.i);
          return rounds?.length
            ? () => rounds.map((x, k) => <RoundTries key={k} game={r.game} round={x} who={who} title={t("admin.fiesta.roundN", { n: k + 1 })} />)
            : null;
        }}
        empty={t("admin.fiesta.none")}
        columns={[
          { key: "i", label: "#", value: (r) => r.i },
          { key: "game", label: t("admin.fiesta.c.game"), align: "left", value: (r) => name(r.game) },
          { key: "ok", label: t("admin.fiesta.c.result"), align: "left", value: (r) => made(r.was), render: (r) => <FiestaResult game={r.was} /> },
          { key: "team", label: t("admin.fiesta.c.form"), align: "left", value: (r) => t(`fiesta.team.${r.team ? "juntos" : "todos"}`) },
          { key: "winner", label: t("admin.fiesta.c.winner"), align: "left", value: (r) => r.winners.map((w) => w.name).join(", "), render: (r) => r.winners.map((w) => w.name).join(", ") || "–" },
          { key: "points", label: t("admin.page.c.score"), value: (r) => r.points, render: (r) => f.n(r.points) },
          { key: "hits", label: t("admin.fiesta.c.right"), value: (r) => (r.was.r ? added(r.was.hits) : null) },
          { key: "misses", label: t("admin.fiesta.c.wrong"), value: (r) => (r.was.r ? added(r.was.miss) : null) },
          { key: "ms", label: t("admin.page.c.time"), value: (r) => r.was.ms?.[1] ?? null, render: (r) => f.ms(r.was.ms?.[1]) },
          { key: "mod", label: t("admin.fiesta.c.mod"), align: "left", value: (r) => r.was.mod ?? "", render: (r) => (r.was.mod ? t(`fiesta.mod.${r.was.mod}.name`, { defaultValue: r.was.mod }) : "–") },
        ]}
      />
      <p className="adm-foot">
        {details?.length ? `${t("admin.fiesta.openGame")} ` : ""}
        {t("admin.fiesta.resultNote")}
      </p>
    </Panel>
  );
}
