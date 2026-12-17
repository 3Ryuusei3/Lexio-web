import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  getMyGame,
  getMyGames,
  type HistoryGame,
  type HistoryGameDetail,
  type HistoryRoomRound,
  type HistoryRound,
} from "../services/gameHistory";
import useUserSubview from "../store/useUserSubview";
import BabelPanel from "./BabelPanel";

const PAGE = 30;
const FILTERS = ["all", "infinite", "arcade", "babel", "daily", "fiesta"] as const;
type Filter = (typeof FILTERS)[number];

const useDate = () => {
  const { i18n } = useTranslation();
  return (iso: string) => {
    const d = new Date(iso);
    const sameYear = d.getFullYear() === new Date().getFullYear();
    return new Intl.DateTimeFormat(i18n.language, {
      day: "numeric",
      month: "short",
      ...(sameYear ? {} : { year: "numeric" }),
      hour: "2-digit",
      minute: "2-digit",
    })
      .format(d)
      .toUpperCase();
  };
};

const duration = (ms?: number) => {
  if (!ms || ms < 0) return null;
  const s = Math.round(ms / 1000);
  const m = Math.floor(s / 60);
  return m >= 60
    ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`
    : `${m}:${String(s % 60).padStart(2, "0")}`;
};

/** How far it got: level, floor or rounds (and the place, in a room) */
function useReach() {
  const { t } = useTranslation();
  return (g: HistoryGame) => {
    if (g.my_place != null) return t("history.place", { place: g.my_place, n: g.players });
    if (g.mode === "babel") return g.won ? t("history.won") : t("history.floor", { n: g.level });
    if (g.mode === "daily" || g.mode === "fiesta") return null;
    return t("history.level", { n: g.level });
  };
}

/**
 * "Mi usuario" › HISTORIAL: the account's games, newest first, of every mode
 * (solo and in rooms), with a filter by mode. A game opens its detail: the
 * numbers, the room's players and each round with the words found.
 */
export default function HistoryView() {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<Filter>("all");
  const [games, setGames] = useState<HistoryGame[] | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error" | "off">("loading");
  const [more, setMore] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const date = useDate();
  const reach = useReach();

  const load = useCallback(
    async (append: boolean) => {
      setStatus("loading");
      try {
        const before = append && games?.length ? games[games.length - 1].started_at : null;
        const page = await getMyGames({ mode: filter === "all" ? null : filter, before, limit: PAGE });
        if (page === null) {
          setStatus("off");
          return;
        }
        setGames((prev) => (append && prev ? [...prev, ...page] : page));
        setMore(page.length === PAGE);
        setStatus("ready");
      } catch {
        setStatus("error");
      }
    },
    [filter, games],
  );

  useEffect(() => {
    setGames(null);
    void load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  // The detail is a view inside the section: "back" comes back to the list
  useEffect(() => {
    if (open == null) return;
    useUserSubview.getState().setBack(() => setOpen(null));
    return () => useUserSubview.getState().setBack(null);
  }, [open]);

  if (open != null) return <HistoryDetail id={open} />;

  return (
    <div className="history">
      <div className="history__filters" role="tablist">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            aria-selected={filter === f}
            className={`history__filter history-tone--${f} ${filter === f ? "is-active" : ""}`}
            onClick={() => setFilter(f)}
          >
            {f === "all" ? t("history.all") : t(`modes.${f}`)}
          </button>
        ))}
      </div>

      {status === "off" ? (
        <p className="friends-empty">{t("history.unavailable")}</p>
      ) : status === "error" && !games?.length ? (
        <div className="history__empty">
          <p className="friends-empty">{t("history.error")}</p>
          <button type="button" className="btn btn--xs" onClick={() => void load(false)}>
            {t("history.retry")}
          </button>
        </div>
      ) : games && games.length === 0 ? (
        <p className="friends-empty">{t("history.empty")}</p>
      ) : (
        <ul className="history__list">
          {(games ?? []).map((g) => {
            const r = reach(g);
            return (
              <li key={g.id}>
                <button
                  type="button"
                  className={`history-row history-tone--${g.mode}`}
                  onClick={() => setOpen(g.id)}
                >
                  <span className="history-row__main">
                    <span className="history-row__mode">
                      {t(`modes.${g.mode}`)}
                      {g.difficulty && g.mode !== "fiesta" && (
                        <small>{t(`difficulties.short.${g.difficulty}`)}</small>
                      )}
                      {g.players > 1 && <small>{t("history.group")}</small>}
                    </span>
                    <span className="history-row__date">{date(g.started_at)}</span>
                  </span>
                  <span className="history-row__side">
                    <span className="history-row__score">
                      {(g.my_score ?? g.score).toLocaleString()}
                    </span>
                    {g.state !== "finished" ? (
                      <small className={`history-row__state is-${g.state}`}>
                        {t(`history.state.${g.state}`)}
                      </small>
                    ) : (
                      r && <small>{r}</small>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {status === "loading" && <p className="friends-empty">{t("history.loading")}</p>}
      {status === "ready" && more && (
        <button type="button" className="btn btn--xs btn--ghost w100" onClick={() => void load(true)}>
          {t("history.more")}
        </button>
      )}
    </div>
  );
}

function HistoryDetail({ id }: { id: number }) {
  const { t } = useTranslation();
  const [game, setGame] = useState<HistoryGameDetail | null | undefined>(undefined);
  const date = useDate();
  const reach = useReach();

  useEffect(() => {
    let alive = true;
    getMyGame(id)
      .then((g) => alive && setGame(g))
      .catch(() => alive && setGame(null));
    return () => {
      alive = false;
    };
  }, [id]);

  if (game === undefined) return <p className="friends-empty">{t("history.loading")}</p>;
  if (game === null) return <p className="friends-empty">{t("history.error")}</p>;

  const mySeat = game.seats?.find((s) => s.me)?.seat;
  const rounds = game.data?.rounds ?? [];
  const r = reach(game);
  const time = duration(game.duration_ms);

  const roundWords = (round: HistoryRound | HistoryRoomRound) => {
    if ("f" in round) return { mine: round.f, all: round.f.length, total: round.n };
    const seats = round.p ?? {};
    const mine = mySeat != null ? (seats[String(mySeat)] ?? []) : [];
    const all = Object.values(seats).reduce((n, w) => n + w.length, 0);
    return { mine, all, total: undefined };
  };

  return (
    <div className={`history-detail history-tone--${game.mode}`}>
      <div className="history-detail__head">
        <h2>
          {t(`modes.${game.mode}`)}
          {game.difficulty && game.mode !== "fiesta" && <small>{t(`difficulties.${game.difficulty}`)}</small>}
        </h2>
        <p>
          {date(game.started_at)}
          {game.name && game.players > 1 ? ` · ${game.name}` : ""}
          {game.state !== "finished" ? ` · ${t(`history.state.${game.state}`)}` : ""}
        </p>
      </div>

      <dl className="history-detail__stats">
        <div>
          <dt>{t("history.points")}</dt>
          <dd>{game.score.toLocaleString()}</dd>
        </div>
        {r && (
          <div>
            <dt>{game.players > 1 ? t("history.result") : t("history.reached")}</dt>
            <dd>{r}</dd>
          </div>
        )}
        {game.rounds > 0 && game.mode !== "daily" && (
          <div>
            <dt>{game.mode === "babel" ? t("history.floors") : t("history.roundsTitle")}</dt>
            <dd>{game.rounds}</dd>
          </div>
        )}
        {time && (
          <div>
            <dt>{t("history.time")}</dt>
            <dd>{time}</dd>
          </div>
        )}
      </dl>

      {game.seats && game.seats.length > 0 && (
        <BabelPanel label={t("history.players")} className="history-detail__panel">
          <ol className="history-seats">
            {game.seats
              .filter((s) => !s.host || s.score > 0)
              .map((s) => (
                <li key={s.seat} className={s.me ? "is-me" : ""}>
                  <span className="history-seats__place">{s.place ?? "–"}</span>
                  <span className="history-seats__name">{s.name}</span>
                  <span className="history-seats__score">{s.score.toLocaleString()}</span>
                </li>
              ))}
          </ol>
        </BabelPanel>
      )}

      {rounds.length > 0 ? (
        <BabelPanel label={t("history.roundsTitle")} className="history-detail__panel">
          <ol className="history-rounds">
            {rounds.map((round, i) => {
              const w = roundWords(round);
              return (
                <li key={i}>
                  <div className="history-rounds__head">
                    <span className="history-rounds__word">{round.w?.toUpperCase()}</span>
                    <span className="history-rounds__count">
                      {w.total != null
                        ? t("history.found", { f: w.all, n: w.total })
                        : mySeat != null
                          ? t("history.foundRoom", { f: w.mine.length, n: w.all })
                          : w.all}
                    </span>
                  </div>
                  {w.mine.length > 0 && (
                    <p className="history-rounds__words">{w.mine.join(" · ").toUpperCase()}</p>
                  )}
                </li>
              );
            })}
          </ol>
        </BabelPanel>
      ) : (
        game.mode !== "fiesta" && <p className="friends-empty">{t("history.noWords")}</p>
      )}
    </div>
  );
}
