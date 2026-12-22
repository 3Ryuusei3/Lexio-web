import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  getAdminGame,
  getAdminGames,
  getAdminPlayer,
  getAdminPlayers,
  removeScore,
  renameUser,
  setAdminRole,
  type AdminGame,
  type PlayerRef,
} from "../services/admin";
import type { HistoryRoomRound, HistoryRound } from "../services/gameHistory";
import useAuthStore from "../store/useAuthStore";
import { sanitizePlayerName } from "../utils";
import { Choice, Confirm, Kpis, Panel, Status, Table } from "./ui";
import { MODE_COLORS, useFmt, useLoad } from "./hooks";

export type Open = (view: { kind: "player"; ref: PlayerRef } | { kind: "game"; id: number; from?: PlayerRef }) => void;

const GAME_MODES = ["all", "arcade", "infinite", "babel", "daily", "fiesta", "sprint"] as const;
const STATES = ["all", "finished", "abandoned", "playing"] as const;

/** JUGADORES: accounts and guests, searched by name */
export function Players({ open }: { open: Open }) {
  const { t } = useTranslation();
  const f = useFmt();
  const [query, setQuery] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const id = window.setTimeout(() => setQ(query.trim()), 300);
    return () => window.clearTimeout(id);
  }, [query]);
  const { data, loading, error } = useLoad(() => getAdminPlayers(q), [q]);

  return (
    <>
      <div className="adm-toolbar">
        <input
          className="adm-input"
          value={query}
          placeholder={t("admin.page.searchPlayer")}
          onChange={(e) => setQuery(e.target.value.toUpperCase())}
          autoComplete="off"
          spellCheck={false}
        />
      </div>
      <Status loading={loading && !data} error={error} />
      {data && (
        <div className="adm-grid2">
          <Panel title={`${t("admin.page.k.accounts")} (${data.accounts.length})`}>
            <Table
              rows={data.accounts}
              rowKey={(a) => a.id}
              onRow={(a) => open({ kind: "player", ref: { user: a.id } })}
              initialSort={{ key: "last", desc: true }}
              columns={[
                { key: "name", label: t("admin.page.c.name"), align: "left", value: (a) => a.name, render: (a) => <>{a.name}{a.admin && <span className="adm-tag">admin</span>}</> },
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
              onRow={(g) => open({ kind: "player", ref: { device: g.device } })}
              initialSort={{ key: "last", desc: true }}
              columns={[
                { key: "name", label: t("admin.page.c.name"), align: "left", value: (g) => g.name },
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

/** A games table, everyone's or a player's, paged from the server */
export function GamesTable({ refTo, open, title }: { refTo?: PlayerRef; open: Open; title: string }) {
  const { t } = useTranslation();
  const f = useFmt();
  const [mode, setMode] = useState<(typeof GAME_MODES)[number]>("all");
  const [state, setState] = useState<(typeof STATES)[number]>("all");
  const [games, setGames] = useState<AdminGame[] | null>(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string>();

  const load = useCallback(
    async (before: string | null) => {
      try {
        const page = await getAdminGames({ ref: refTo, mode: mode === "all" ? null : mode, before, limit: 100 });
        setGames((prev) => (before && prev ? [...prev, ...page] : page));
        setMore(page.length === 100);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    },
    [refTo, mode],
  );
  useEffect(() => {
    setGames(null);
    void load(null);
  }, [load]);

  const rows = (games ?? []).filter((g) => state === "all" || g.state === state);
  return (
    <Panel
      title={`${title}${games ? ` (${rows.length}${more ? "+" : ""})` : ""}`}
      actions={
        <>
          <Choice value={mode} options={GAME_MODES.map((m) => ({ key: m, label: m === "all" ? t("admin.page.all") : t(`modes.${m}`) }))} onChange={setMode} />
          <Choice value={state} options={STATES.map((s) => ({ key: s, label: s === "all" ? t("admin.page.all") : t(`history.state.${s}`) }))} onChange={setState} />
        </>
      }
    >
      <Status loading={games === null && !error} error={error} />
      {games && (
        <Table
          rows={rows}
          rowKey={(g) => g.id}
          onRow={(g) => open({ kind: "game", id: g.id, from: refTo })}
          columns={[
            { key: "started", label: t("admin.page.c.date"), align: "left", value: (g) => g.started_at, render: (g) => f.dateTime(g.started_at) },
            ...(refTo ? [] : [{ key: "name", label: t("admin.page.c.name"), align: "left" as const, value: (g: AdminGame) => g.name ?? "", render: (g: AdminGame) => <>{g.name}{g.user_id ? " ✓" : ""}</> }]),
            { key: "mode", label: t("admin.page.c.mode"), align: "left", value: (g) => t(`modes.${g.mode}`), render: (g) => <><i className="adm-dot" style={{ background: MODE_COLORS[g.mode] }} />{t(`modes.${g.mode}`)}{g.difficulty ? <small className="adm-dim"> · {t(`difficulties.short.${g.difficulty}`, { defaultValue: g.difficulty })}</small> : null}{g.players > 1 ? <small className="adm-dim"> · {t("admin.page.playersN", { n: g.players })}</small> : null}</> },
            { key: "state", label: t("admin.page.c.state"), align: "left", value: (g) => g.state, render: (g) => <span className={`adm-state is-${g.state}`}>{t(`history.state.${g.state}`)}{g.removed ? ` · ${t("admin.page.removedTag")}` : ""}</span> },
            { key: "score", label: t("admin.page.c.score"), value: (g) => g.my_score ?? g.score },
            { key: "ms", label: t("admin.page.c.time"), value: (g) => g.duration_ms ?? null, render: (g) => f.ms(g.duration_ms) },
          ]}
        />
      )}
      {more && (
        <button type="button" className="adm-btn adm-more" onClick={() => void load(games?.[games.length - 1]?.started_at ?? null)}>
          {t("admin.page.loadMore")}
        </button>
      )}
    </Panel>
  );
}

/** One player: facts, numbers by mode, actions, their games */
export function PlayerDetail({ refTo, open }: { refTo: PlayerRef; open: Open }) {
  const { t } = useTranslation();
  const f = useFmt();
  const myId = useAuthStore((s) => s.user?.id);
  const { data: p, loading, error, reload } = useLoad(() => getAdminPlayer(refTo), [JSON.stringify(refTo)]);
  const [name, setName] = useState("");
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const isAccount = "user" in refTo;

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
      <h1 className="adm-h1">
        {p.name || "—"} {isAccount ? "✓" : ""}
        {p.admin && <span className="adm-tag">admin</span>}
        <small>{isAccount ? refTo.user : refTo.device}</small>
      </h1>
      <Kpis
        items={[
          { label: t("admin.page.c.games"), value: f.n(totals.games) },
          { label: t("admin.page.c.finished"), value: f.pct(totals.finished, totals.games) },
          { label: t("admin.page.c.totalTime"), value: f.ms(totals.ms) },
          { label: t("admin.page.c.last"), value: f.date(p.modes.reduce<string | null>((m, x) => (!m || (x.last && x.last > m) ? x.last : m), null)) },
        ]}
      />

      <div className="adm-grid2">
        <Panel title={t("admin.page.byMode")}>
          <Table
            rows={p.modes}
            rowKey={(m) => m.mode}
            columns={[
              { key: "mode", label: t("admin.page.c.mode"), align: "left", value: (m) => t(`modes.${m.mode}`) },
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

      <GamesTable refTo={refTo} open={open} title={t("admin.page.games")} />
    </>
  );
}

/** One game whole: every field, its players, its rounds with words */
export function GameDetail({ id, from, open }: { id: number; from?: PlayerRef; open: Open }) {
  const { t } = useTranslation();
  const f = useFmt();
  const { data: g, loading, error, reload } = useLoad(() => getAdminGame(id), [id]);
  const [msg, setMsg] = useState<string | null>(null);
  if (!g) return <Status loading={loading} error={error ?? (loading ? undefined : t("admin.page.notFound"))} />;

  const fromUser = from && "user" in from ? from.user : null;
  const mySeat = fromUser ? g.seats?.find((s) => s.user_id === fromUser)?.seat : undefined;
  const owner: PlayerRef | null = g.user_id ? { user: g.user_id } : g.device_id ? { device: g.device_id } : null;
  const rounds = (g.data?.rounds ?? []) as (HistoryRound | HistoryRoomRound)[];

  const facts: [string, React.ReactNode][] = [
    [t("admin.page.c.mode"), `${t(`modes.${g.mode}`)}${g.difficulty ? ` · ${t(`difficulties.${g.difficulty}`, { defaultValue: g.difficulty })}` : ""} · ${g.language.toUpperCase()}`],
    [t("admin.page.c.state"), t(`history.state.${g.state}`)],
    [t("admin.page.c.name"), owner ? <button type="button" className="adm-link" onClick={() => open({ kind: "player", ref: owner })}>{g.name}{g.user_id ? " ✓" : ""}</button> : (g.name ?? "–")],
    [t("admin.page.c.score"), f.n(g.score)],
    [t("admin.page.c.level"), f.n(g.level)],
    [t("admin.page.c.rounds"), `${g.rounds} (${t("admin.page.perfects", { n: g.perfects })})`],
    [t("admin.page.c.won"), g.won ? "✓" : "–"],
    [t("admin.page.c.time"), f.ms(g.duration_ms)],
    [t("admin.page.c.started"), f.dateTime(g.started_at)],
    [t("admin.page.c.updated"), f.dateTime(g.updated_at)],
    ...(g.room ? [[t("admin.page.c.room"), `${g.room} · ${t("admin.page.playersN", { n: g.players })}`] as [string, string]] : []),
    ...(g.challenge ? [[t("admin.page.c.challenge"), `#${g.challenge}`] as [string, string]] : []),
    [t("admin.page.c.platform"), g.platform ? t(`admin.platform.${g.platform}`, { defaultValue: g.platform }) : "–"],
    [t("admin.page.c.build"), g.build?.slice(0, 7) ?? "–"],
    [t("admin.page.c.source"), g.source ?? "–"],
    [t("admin.page.c.device"), g.device_id ?? "–"],
    ["ID", String(g.id)],
  ];

  return (
    <>
      <h1 className="adm-h1">
        {t(`modes.${g.mode}`)} #{g.id}
        <small>{f.dateTime(g.started_at)}</small>
      </h1>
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
              onRow={(s) => s.user_id && open({ kind: "player", ref: { user: s.user_id } })}
              columns={[
                { key: "place", label: t("admin.page.c.place"), value: (s) => s.place ?? null },
                { key: "name", label: t("admin.page.c.name"), align: "left", value: (s) => s.name ?? "", render: (s) => <>{s.name}{s.user_id ? " ✓" : ""}{s.host ? ` (${t("admin.page.host")})` : ""}</> },
                { key: "score", label: t("admin.page.c.score"), value: (s) => s.score },
                { key: "seat", label: t("admin.page.c.seat"), value: (s) => s.seat },
              ]}
            />
          </Panel>
        )}
      </div>
      {rounds.length > 0 && (
        <Panel title={`${t("admin.page.c.rounds")} (${rounds.length})`}>
          <Table
            rows={rounds.map((r, i) => ({ ...r, i: i + 1 }))}
            rowKey={(r) => r.i}
            columns={[
              { key: "i", label: "#", value: (r) => r.i },
              { key: "w", label: t("admin.page.c.board"), align: "left", value: (r) => (r.w ?? "").toUpperCase() },
              {
                key: "found",
                label: t("admin.page.c.found"),
                value: (r) => ("f" in r ? r.f.length : Object.values(r.p ?? {}).flat().length),
                render: (r) => ("f" in r ? `${r.f.length}${r.n != null ? ` / ${r.n}` : ""}` : String(new Set(Object.values(r.p ?? {}).flat()).size)),
              },
              {
                key: "words",
                label: t("admin.page.c.words"),
                align: "left",
                value: () => null,
                render: (r) =>
                  "f" in r ? (
                    <span className="adm-words">{r.f.join(" · ")}</span>
                  ) : (
                    <span className="adm-words">
                      {Object.entries(r.p ?? {}).map(([seat, w]) => (
                        <span key={seat} className={Number(seat) === mySeat ? "is-me" : ""}>
                          <b>{g.seats?.find((s) => String(s.seat) === seat)?.name ?? seat}:</b> {w.join(" · ")}
                        </span>
                      ))}
                    </span>
                  ),
              },
            ]}
          />
        </Panel>
      )}
      {g.details && (
        <Panel title={t("admin.page.details")}>
          <pre className="adm-pre">{JSON.stringify(g.details, null, 2)}</pre>
        </Panel>
      )}
    </>
  );
}
