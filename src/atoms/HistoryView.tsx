import { fiestaGameRows, type SavedFiesta } from "../domain/fiestaHistory";
import {
  useCallback,
  useEffect,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import { createPortal } from "react-dom";
import closeIcon from "../assets/close.svg";

import {
  getMyGame,
  getMyGames,
  getMyLanguages,
  type HistoryGame,
  type HistoryGameDetail,
  type HistoryRoomRound,
  type HistoryRound,
} from "../services/gameHistory";
import useUserSubview from "../store/useUserSubview";
import useMobileLayout from "../hooks/useMobileLayout";
import BabelPanel from "./BabelPanel";
import BoardModal, { WordsBoard } from "./BoardModal";
import StatBox from "./StatBox";
import { BossTile } from "./BossIcon";
import BabelScoreBreakdown from "../components/babel/BabelScoreBreakdown";
import ArcadeScoreBreakdown from "../components/arcade/ArcadeScoreBreakdown";
import type { RunTotals } from "../modes/arcade/run";
import BabelOwnedCards from "../components/babel/BabelOwnedCards";
import { BabelCardPeek } from "../components/babel/BabelPanels";
import { computeEffects, type OwnedCard } from "../modes/babel/cards";
import {
  runPoints,
  type FloorResult,
  type ScoreBreakdown,
} from "../modes/babel/economy";
import { MODE_SYMBOL } from "./modeSymbols";
import SegmentedTabs from "./SegmentedTabs";
import { TAG_ICON } from "./modeTags";
import ClanEmblem from "./ClanEmblem";
import { useClanBadge } from "../store/useClanBadges";
import {
  formatDuration as duration,
  useHistoryDate as useDate,
  useHistoryReach as useReach,
} from "./historyFormat";

// Fetched 20 at a time; a page shows as many rows as fit
const FETCH = 20;
const MIN_PER_PAGE = 3;
// (CLÁSICO, the old INFINITO, last)
const FILTERS = [
  "all",
  "arcade",
  "babel",
  "sprint",
  "daily",
  "fiesta",
  "infinite",
] as const;
type Filter = (typeof FILTERS)[number];
// Who played: everyone, solo, a group (filtered here, over what's loaded)
const WHO = ["all", "solo", "room"] as const;
type Who = (typeof WHO)[number];
// The words' language ("all", "es", "en"), over what's loaded too
type Lang = string;

/** The filters: the mode (chips in its colour) and who played (solo /
 *  group), and the language when they've played in more than one; stacked: in
 *  the phones' window, one group under the other */
function HistoryFilters({
  filter,
  who,
  lang,
  langs,
  onFilter,
  onWho,
  onLang,
  stacked = false,
}: {
  filter: Filter;
  who: Who;
  lang: Lang;
  /** Those played in: with one there's nothing to filter */
  langs: string[];
  onFilter: (f: Filter) => void;
  onWho: (w: Who) => void;
  onLang: (l: Lang) => void;
  stacked?: boolean;
}) {
  const { t } = useTranslation();
  const chip = (
    key: string,
    active: boolean,
    label: string,
    onClick: () => void,
    tone: string,
  ) => (
    <button
      key={key}
      type="button"
      role="tab"
      aria-selected={active}
      className={`history__filter history-tone--${tone} ${active ? "is-active" : ""}`}
      onClick={onClick}
    >
      {label}
    </button>
  );
  return (
    <div className={`history__filters ${stacked ? "is-stacked" : ""}`}>
      {stacked && <p className="history__filters-label">{t("history.mode")}</p>}
      <div className="history__filters-group" role="tablist">
        {FILTERS.map((f) =>
          chip(
            f,
            filter === f,
            f === "all" ? t("history.all") : t(`modes.${f}`),
            () => onFilter(f),
            f,
          ),
        )}
      </div>
      {stacked && <p className="history__filters-label">{t("history.who")}</p>}
      <div
        className="history__filters-group history__filters-who"
        role="tablist"
      >
        {WHO.map((w) =>
          chip(
            w,
            who === w,
            w === "all" ? t("history.all") : t(`home.tags.${w}`),
            () => onWho(w),
            "all",
          ),
        )}
      </div>
      {langs.length > 1 && (
        <>
          {stacked && (
            <p className="history__filters-label">{t("history.language")}</p>
          )}
          <div
            className="history__filters-group history__filters-lang"
            role="tablist"
          >
            {["all", ...langs].map((l) =>
              chip(
                l,
                lang === l,
                l === "all" ? t("history.all") : l.toUpperCase(),
                () => onLang(l),
                "all",
              ),
            )}
          </div>
        </>
      )}
    </div>
  );
}

/** How many rows fit in the list's box (all its height, the pager under it) */
function useRowsThatFit() {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const [rows, setRows] = useState(4);
  useEffect(() => {
    if (!el || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const rem =
        parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      // (a row and the gap under it: --row-h and 0.375rem)
      const row = 4.5 * rem;
      const gap = 0.375 * rem;
      const n = Math.floor((el.clientHeight + gap) / (row + gap));
      setRows(Math.max(MIN_PER_PAGE, Math.min(12, n)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return [setEl, rows] as const;
}

/**
 * The game history: its own screen, opened from "Mi usuario" › CUENTA (the
 * whole box, as tall as the user's page). The games on the left, newest
 * first, with a filter by mode, as many a page as fit; the one picked, whole,
 * on the right. Phones: the list, and a game takes its place ("back" returns).
 */
export default function HistoryScreen() {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const [filter, setFilter] = useState<Filter>("all");
  const [who, setWho] = useState<Who>("all");
  const [lang, setLang] = useState<Lang>("all");
  const [langs, setLangs] = useState<string[]>([]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [games, setGames] = useState<HistoryGame[] | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error" | "off">(
    "loading",
  );
  const [more, setMore] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const [page, setPage] = useState(0);
  const [listRef, perPage] = useRowsThatFit();
  const date = useDate();

  const load = useCallback(
    async (append: boolean) => {
      setStatus("loading");
      try {
        const before =
          append && games?.length ? games[games.length - 1].started_at : null;
        const batch = await getMyGames({
          mode: filter === "all" ? null : filter,
          before,
          limit: FETCH,
        });
        if (batch === null) {
          setStatus("off");
          return;
        }
        setGames((prev) => (append && prev ? [...prev, ...batch] : batch));
        setMore(batch.length === FETCH);
        setStatus("ready");
      } catch {
        setStatus("error");
      }
    },
    [filter, games],
  );

  useEffect(() => {
    setGames(null);
    setPage(0);
    void load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  // The languages played in: the server's, and those of the games seen (kept
  // when the mode changes)
  const addLangs = useCallback(
    (more: string[]) =>
      setLangs((prev) => {
        const all = new Set([...prev, ...more.filter(Boolean)]);
        // (ES first, as everywhere)
        return all.size === prev.length ? prev : [...all].sort().reverse();
      }),
    [],
  );
  useEffect(() => {
    getMyLanguages().then(addLangs, () => {});
  }, [addLangs]);
  useEffect(() => {
    if (games) addLangs(games.map((g) => g.language));
  }, [games, addLangs]);

  // Solo / group and the language: over the loaded games
  const shown = (games ?? []).filter(
    (g) =>
      (who === "all" || (who === "room") === g.players > 1) &&
      (lang === "all" || g.language === lang),
  );

  // Desktop: the first game open on the right from the start
  useEffect(() => {
    if (
      !isMobile &&
      shown.length &&
      (open == null || !shown.some((g) => g.id === open))
    )
      setOpen(shown[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [games, who, lang, isMobile]);

  const pages = Math.max(1, Math.ceil(shown.length / perPage));
  // (more rows fit now: the page stays within the games)
  const shownPage = Math.min(page, pages - 1);
  // Filtered by players or language, a page may need more games: the next batch, on
  // its own, until it's full or there are no more
  useEffect(() => {
    if (status === "ready" && more && shown.length < (shownPage + 1) * perPage)
      void load(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, more, shown.length, shownPage, perPage]);
  // The next page: past what's loaded, the next batch first
  const nextPage = async () => {
    if (shownPage + 1 < pages) return setPage(shownPage + 1);
    if (!more) return;
    setPage(shownPage + 1);
    await load(true);
  };
  const pickWho = (w: Who) => {
    setWho(w);
    setPage(0);
  };
  const pickLang = (l: Lang) => {
    setLang(l);
    setPage(0);
  };

  const pickFilter = (f: Filter) => {
    setFilter(f);
    if (!isMobile) setOpen(null);
  };
  const close = () => useUserSubview.getState().setHistory(false);
  // Phones, a game open: "back" goes back to the list
  const back = () => (isMobile && open != null ? setOpen(null) : close());
  const showList = !isMobile || open == null;
  const showDetail = open != null;

  return (
    <>
      <div className="mode-head">
        <button
          type="button"
          className="btn btn--xs btn--ghost mode-head__back"
          onClick={back}
          aria-label={t("common.back")}
          title={t("common.back")}
        >
          <span aria-hidden="true">‹</span>
          <span className="mode-head__back-label" aria-hidden="true">
            {t("common.back")}
          </span>
        </button>
        <h2 className="mode-head__badge history-screen__title">
          {t("user.tabs.history")}
        </h2>
      </div>

      <div
        className={`history history-screen ${showDetail ? "has-detail" : ""}`}
      >
        {showList &&
          (isMobile ? (
            // Phones: one button, the filters in a window
            <button
              type="button"
              className="history__filters-button"
              onClick={() => setFiltersOpen(true)}
            >
              <span>{t("history.filters")}</span>
              <span className="history__filters-now">
                {filter === "all" ? t("history.all") : t(`modes.${filter}`)}
                {who !== "all" && ` · ${t(`home.tags.${who}`)}`}
                {lang !== "all" && ` · ${lang.toUpperCase()}`}
              </span>
            </button>
          ) : (
            <HistoryFilters
              filter={filter}
              who={who}
              lang={lang}
              langs={langs}
              onFilter={pickFilter}
              onWho={pickWho}
              onLang={pickLang}
            />
          ))}
        {filtersOpen &&
          createPortal(
            <div
              className="modal open"
              onClick={() => setFiltersOpen(false)}
              role="presentation"
            >
              <div
                className="modal__content history-filters-modal"
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
                aria-label={t("history.filters")}
              >
                <button
                  type="button"
                  className="modal__close btn btn--lost btn--xs"
                  onClick={() => setFiltersOpen(false)}
                  aria-label={t("common.close")}
                >
                  <img src={closeIcon} alt="" width={16} height={16} />
                </button>
                <h2 className="modal__title">{t("history.filters")}</h2>
                <HistoryFilters
                  filter={filter}
                  who={who}
                  lang={lang}
                  langs={langs}
                  onFilter={pickFilter}
                  onWho={pickWho}
                  onLang={pickLang}
                  stacked
                />
                <button
                  type="button"
                  className="btn"
                  onClick={() => setFiltersOpen(false)}
                >
                  {t("history.seeGames")}
                </button>
              </div>
            </div>,
            document.body,
          )}
        {showList && (
          <div className="history-screen__list">
            {status === "off" ? (
              <p className="friends-empty">{t("history.unavailable")}</p>
            ) : status === "error" && !games?.length ? (
              <div className="history__empty">
                <p className="friends-empty">{t("history.error")}</p>
                <button
                  type="button"
                  className="btn btn--xs"
                  onClick={() => void load(false)}
                >
                  {t("history.retry")}
                </button>
              </div>
            ) : games && shown.length === 0 && !more ? (
              <p className="friends-empty">{t("history.empty")}</p>
            ) : (
              <div className="history__paged">
                <ul className="history__list" ref={listRef}>
                  {shown
                    .slice(shownPage * perPage, shownPage * perPage + perPage)
                    .map((g) => (
                      <li key={g.id}>
                        <HistoryRow
                          game={g}
                          date={date(g.started_at)}
                          active={!isMobile && g.id === open}
                          onOpen={() => setOpen(g.id)}
                        />
                      </li>
                    ))}
                  {status === "loading" && !games?.length && (
                    <li className="friends-empty">{t("history.loading")}</li>
                  )}
                </ul>
                {games && games.length > 0 && (
                  <div className="history__pager">
                    <button
                      type="button"
                      className="btn btn--xs"
                      disabled={shownPage === 0}
                      onClick={() => setPage(shownPage - 1)}
                      aria-label={t("history.prev")}
                    >
                      <svg
                        viewBox="0 0 24 24"
                        className="history__chevron"
                        aria-hidden="true"
                      >
                        <path d="M15 5l-7 7 7 7" />
                      </svg>
                    </button>
                    <span>
                      {shownPage + 1} / {pages}
                      {more ? "+" : ""}
                    </span>
                    <button
                      type="button"
                      className="btn btn--xs"
                      disabled={
                        status === "loading" ||
                        (shownPage + 1 >= pages && !more)
                      }
                      onClick={nextPage}
                      aria-label={t("history.next")}
                    >
                      <svg
                        viewBox="0 0 24 24"
                        className="history__chevron"
                        aria-hidden="true"
                      >
                        <path d="M9 5l7 7-7 7" />
                      </svg>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {showDetail ? (
          <div className="history-screen__detail">
            <HistoryDetail key={open} id={open} />
          </div>
        ) : (
          !isMobile && (
            <div className="history-screen__detail history-screen__detail--empty">
              <p className="friends-empty">{t("history.pick")}</p>
            </div>
          )
        )}
      </div>
    </>
  );
}

// Difficulty tag colours: the game's chips (DifficultyTag)
const DIFFICULTY_TONE: Record<string, string> = {
  kids: "var(--clr-still)",
  easy: "var(--clr-win)",
  medium: "var(--clr-accent-primary)",
  hard: "var(--clr-lose)",
};

/** Solo / group (with its icon), as the mode tiles' tags, and the
 *  difficulty, as the game's chips; then a short extra (FIESTA's podium, the daily word) */
function HistoryTags({
  game: g,
  extra,
}: {
  game: HistoryGame;
  extra?: ReactNode;
}) {
  const { t } = useTranslation();
  const tag: "solo" | "room" = g.players > 1 ? "room" : "solo";
  // A group or clan: its chip says it (in place of GRUPO, so its name fits)
  const who = hasWho(g) && !extra;
  return (
    <span className="history-row__tags">
      {who ? (
        <HistoryWho game={g} />
      ) : (
        <span className="history-tag">
          <span
            className="history-tag__icon"
            style={{ "--icon": `url("${TAG_ICON[tag]}")` } as CSSProperties}
          />
          {t(`home.tags.${tag}`)}
        </span>
      )}
      {g.difficulty && g.mode !== "fiesta" && (
        <span
          className="history-tag history-tag--difficulty"
          style={
            {
              "--tag":
                DIFFICULTY_TONE[g.difficulty] ?? "var(--clr-accent-primary)",
            } as CSSProperties
          }
        >
          {t(`difficulties.${g.difficulty}`)}
        </span>
      )}
      {extra && <span className="history-row__extra">{extra}</span>}
    </span>
  );
}

/** Who played it, when it isn't just the player: the group or clan, as
 *  the JUGAR COMO chip (the clan's emblem; a group, its initial) */
const hasWho = (g: HistoryGame) => !!g.name && (g.players > 1 || !!g.clan_id);

function HistoryWho({ game: g }: { game: HistoryGame }) {
  const badge = useClanBadge(g.clan_id);
  return (
    <span className="group-clans__chip history-who">
      {badge ? (
        <ClanEmblem
          emblem={badge.emblem}
          color={badge.color}
          ink={badge.ink}
          size="sm"
        />
      ) : (
        <span
          className="history-tag__icon"
          style={{ "--icon": `url("${TAG_ICON.room}")` } as CSSProperties}
        />
      )}
      <span className="history-who__name">{g.name}</span>
    </span>
  );
}

/** A FIESTA saved before its result was (all at 0, no games list) */
const fiestaWithoutResult = (g: HistoryGame) =>
  g.mode === "fiesta" &&
  !!g.preview?.podium?.length &&
  g.preview.podium.every((s) => !s.s);

/** The short extra of a row: FIESTA's podium, the daily challenge's word */
function rowExtra(g: HistoryGame) {
  const p = g.preview;
  if (g.mode === "fiesta" && p?.podium?.length && !fiestaWithoutResult(g)) {
    return p.podium.map((s, i) => `${i + 1}. ${s.n ?? "—"}`).join("  ");
  }
  // (the daily challenge: words found, not the word itself)
  if (g.mode === "daily" && p?.total) return `${p.found ?? 0}/${p.total}`;
  return null;
}

/** The points to show: BABEL in a room is played as a team (the group's),
 *  and so is SPRINT's COOPERATIVO (it has no places); other rooms, the
 *  player's own */
const gamePoints = (g: HistoryGame, seat?: number) => {
  if (g.mode === "babel" || (g.mode === "sprint" && g.my_place == null)) return g.score;
  const own = (g as HistoryGameDetail).seats?.find(
    (s) => s.seat === seat,
  )?.score;
  return own ?? g.my_score ?? g.score;
};

/** How it ended: a word in its colour */
function useEnd() {
  const { t } = useTranslation();
  const reach = useReach();
  return (g: HistoryGame, place?: number | null) => {
    if (g.state !== "finished")
      return {
        text: t(`history.state.${g.state}`),
        tone: g.state === "playing" ? "still" : "lose",
      };
    if (fiestaWithoutResult(g))
      return { text: t("history.noResult"), tone: "plain" };
    if (g.mode === "babel" && g.won)
      return { text: t("history.won"), tone: "still" };
    const p = place ?? g.my_place;
    if (p != null)
      return {
        text: t("history.place", { place: p, n: g.players }),
        tone: p === 1 ? "gold" : "plain",
        isPlace: true,
      };
    const r = reach(g);
    return r ? { text: r, tone: "plain" } : null;
  };
}

/** A game in the mode tiles' look: the mode's icon, its name and tags; on
 *  the right the date, the points and how it ended. The list's row and the
 *  head of its page are the same. */
function HistoryHead({
  game: g,
  date,
  extra,
  seat,
  active,
  note,
  onOpen,
}: {
  game: HistoryGame;
  date: string;
  extra: ReactNode;
  /** (its page: the room seat it's seen from) */
  seat?: number;
  /** (the list: the one open on the right) */
  active?: boolean;
  /** (its page: a line under the points when it has no ending, the time) */
  note?: string | null;
  onOpen?: () => void;
}) {
  const { t } = useTranslation();
  const place = (g as HistoryGameDetail).seats?.find(
    (x) => x.seat === seat,
  )?.place;
  const end = useEnd()(g, place);
  const noResult = fiestaWithoutResult(g);
  const body = (
    <>
      <span className="history-row__icon" aria-hidden="true">
        {MODE_SYMBOL[g.mode as keyof typeof MODE_SYMBOL]}
      </span>
      <span className="history-row__main">
        <span className="history-row__title">
          <span className="history-row__name">{t(`modes.${g.mode}`)}</span>
          {/* The words' language (here: the tags' line is full on a phone) */}
          {g.language && (
            <span className="history-tag history-tag--language">
              {g.language.toUpperCase()}
            </span>
          )}
        </span>
        <HistoryTags game={g} extra={extra} />
      </span>
      <span className="history-row__side">
        <span className="history-row__date">{date}</span>
        <span className="history-row__score">
          {noResult ? "—" : gamePoints(g, seat).toLocaleString()}
        </span>
        {end ? (
          <span className={`history-row__end is-${end.tone}`}>{end.text}</span>
        ) : (
          note && <span className="history-row__end is-plain">{note}</span>
        )}
      </span>
    </>
  );
  return onOpen ? (
    <button
      type="button"
      className={`history-row history-tone--${g.mode} ${active ? "is-active" : ""}`}
      aria-pressed={active}
      onClick={onOpen}
    >
      {body}
    </button>
  ) : (
    <div className={`history-row history-row--head history-tone--${g.mode}`}>
      {body}
    </div>
  );
}

function HistoryRow({
  game,
  date,
  active,
  onOpen,
}: {
  game: HistoryGame;
  date: string;
  active?: boolean;
  onOpen: () => void;
}) {
  return (
    <HistoryHead
      game={game}
      date={date}
      extra={rowExtra(game)}
      note={
        game.mode === "daily"
          ? (game.preview?.word?.toUpperCase() ?? null)
          : null
      }
      active={active}
      onOpen={onOpen}
    />
  );
}

function HistoryDetail({ id }: { id: number }) {
  const { t } = useTranslation();
  const [game, setGame] = useState<HistoryGameDetail | null | undefined>(
    undefined,
  );

  useEffect(() => {
    let alive = true;
    getMyGame(id)
      .then((g) => alive && setGame(g))
      .catch(() => alive && setGame(null));
    return () => {
      alive = false;
    };
  }, [id]);

  if (game === undefined)
    return <p className="friends-empty">{t("history.loading")}</p>;
  if (game === null)
    return <p className="friends-empty">{t("history.error")}</p>;
  return <GameDetailBody game={game} />;
}

type BabelTab = "stats" | "rounds" | "cards" | "players";

type BabelDetails = {
  cards?: OwnedCard[];
  floors?: FloorResult[];
  boss?: string;
  errors?: number;
  breakdown?: ScoreBreakdown;
};
/** INFINITO arcade: where its points came from (games from December 2026) */
type ArcadeDetails = { breakdown?: Partial<RunTotals> };

/**
 * A game whole, under the same head as its row: its numbers in the game's
 * stat tiles, the room's players and each round with its words. BABEL in
 * tabs, with the end of a run's pieces (score breakdown, cards by kind);
 * the daily challenge, its whole board.
 */
function GameDetailBody({ game }: { game: HistoryGameDetail }) {
  const { t, i18n } = useTranslation();
  // (4-digit numbers grouped too, as in the game)
  const num = (n: number) =>
    new Intl.NumberFormat(i18n.language, {
      useGrouping: "always",
    } as unknown as Intl.NumberFormatOptions).format(n);
  const date = useDate();
  const mySeat = game.seats?.find((s) => s.me)?.seat;
  const rounds = game.data?.rounds ?? [];
  const time = duration(game.duration_ms);
  const [tab, setTab] = useState<BabelTab>("stats");
  const [peek, setPeek] = useState<OwnedCard | null>(null);
  const isBabel = game.mode === "babel";
  const isArcade = game.mode === "arcade";
  const noResult = fiestaWithoutResult({
    ...game,
    preview: { podium: game.seats?.map((s) => ({ n: s.name, s: s.score })) },
  });

  // BABEL: its cards, boss, floors and score (from its score's details)
  const d = (game.details ?? {}) as BabelDetails;
  const babelCards = Array.isArray(d.cards)
    ? d.cards.filter((c) => !!c?.id)
    : [];
  const floors = Array.isArray(d.floors)
    ? d.floors.filter((f) => typeof f?.floor === "number")
    : [];
  const boss = typeof d.boss === "string" ? d.boss : null;
  const breakdown =
    isBabel && d.breakdown && typeof d.breakdown.total === "number"
      ? d.breakdown
      : null;
  // INFINITO: its points' breakdown
  const ad = (game.details ?? {}) as ArcadeDetails;
  const arcadeTotals =
    isArcade && ad.breakdown && typeof ad.breakdown.letters === "number"
      ? ad.breakdown
      : null;
  // FIESTA: the games played, in order, and who won each one
  const fiestaGames = fiestaGameRows(game.data?.fiesta as SavedFiesta | undefined, game.seats ?? []);
  const seats = (game.seats ?? []).filter((s) => !s.host || s.score > 0);

  // ── Stat tiles, as at the end of a game ──
  const tiles: ReactNode[] = [];
  const tile = (key: string, props: Parameters<typeof StatBox>[0]) =>
    tiles.push(<StatBox key={key} size="sm" {...props} />);
  if (isBabel) {
    const reached = game.won ? 10 : game.level;
    tile("floor", {
      label: t("babel.summary.reachedShort"),
      value: `${reached}/10`,
      accent: "white",
    });
    if (time)
      tile("time", { label: t("history.time"), value: time, accent: "cyan" });
    if (floors.length) {
      tile("words", {
        label: t("history.words"),
        value: floors.reduce((n, f) => n + (f.wordsFound ?? 0), 0),
        accent: "yellow",
      });
      tile("perfects", {
        label: t("history.perfects"),
        value: floors.filter((f) => f.perfect).length,
        accent: "green",
      });
    }
    if (typeof d.errors === "number")
      tile("errors", {
        label: t("history.errors"),
        value: d.errors,
        accent: "orange",
      });
    // Its boss: a tile with its face and name
    if (boss)
      tiles.push(
        <div
          key="boss"
          className="score__container--box score__container--box-sm stat-box stat-box--red history-boss"
        >
          <p>{t("history.bossLabel")}</p>
          <h3>
            <BossTile bossId={boss} level={2} />
            {t(`babel.bosses.${boss}.name`, { defaultValue: boss })}
          </h3>
        </div>,
      );
  } else {
    if (game.rounds > 0 && game.mode !== "daily" && game.mode !== "fiesta")
      tile("rounds", {
        label: t("history.roundsTitle"),
        value: game.rounds,
        accent: "yellow",
      });
    if (game.perfects > 0)
      tile("perfects", {
        label: t("history.perfects"),
        value: game.perfects,
        accent: "green",
      });
    if (game.mode === "fiesta" && game.players > 1)
      tile("players", {
        label: t("history.players"),
        value: game.players,
        accent: "pink",
      });
    // (the daily challenge: its time goes up with the points)
    if (time && game.mode !== "daily")
      tile("time", { label: t("history.time"), value: time, accent: "cyan" });
  }
  // The daily challenge's word and words found, as on its row
  const daily0 = rounds[0] && "f" in rounds[0] ? rounds[0] : null;
  const dailyExtra = daily0?.n ? `${daily0.f.length}/${daily0.n}` : null;
  const stats = tiles.length > 0 && (
    <div className="stat-grid history-detail__stats">{tiles}</div>
  );

  const roundWords = (round: HistoryRound | HistoryRoomRound) => {
    if ("f" in round)
      return {
        mine: round.f,
        others: [] as string[],
        all: round.f.length,
        // (SPRINT: of the ones the level asked for)
        total: round.g ?? round.n,
      };
    const p = round.p ?? {};
    // Watching (no seat): everyone's words count as the others'
    const mine = mySeat != null ? (p[String(mySeat)] ?? []) : [];
    const others = [
      ...new Set(
        Object.entries(p)
          .filter(([seat]) => seat !== String(mySeat))
          .flatMap(([, w]) => w),
      ),
    ].filter((w) => !mine.includes(w));
    return {
      mine,
      others,
      // (SPRINT, VERSUS: each one had to find them all alone)
      all: round.es ? mine.length : mine.length + others.length,
      total: round.g as number | undefined,
    };
  };
  /** What a round scored: mine, or the group's */
  const roundPoints = (round: HistoryRound | HistoryRoomRound) => {
    if ("f" in round) return round.p;
    return round.ps ? (mySeat != null ? round.ps[String(mySeat)] : undefined) : round.s;
  };
  // (SPRINT, VERSUS: the levels others reached and I didn't aren't mine)
  const reachedRound = (round: HistoryRound | HistoryRoomRound) =>
    "f" in round || !round.es || mySeat == null || String(mySeat) in round.es;

  // A round's board in a window: every word it had, the player's, the
  // others' and the missed ones
  const [board, setBoard] = useState<number | null>(null);
  const boardRound = board != null ? rounds[board] : null;
  const boardWords = boardRound ? roundWords(boardRound) : null;
  const roundLabel = (i: number) =>
    t(isBabel ? "history.floor" : "history.level", { n: i + 1 });

  const roundOrder = rounds.map((_, i) => i).filter((i) => reachedRound(rounds[i]));
  if (!isBabel) roundOrder.reverse();
  const roundsPanel = rounds.length > 0 && (
    <BabelPanel
      label={t("history.roundsTitle")}
      className="history-detail__panel"
    >
      <ol className="history-rounds">
        {/* (the last level first: where the game ended is what you look
            for) */}
        {roundOrder.map((i) => {
          const round = rounds[i];
          const w = roundWords(round);
          return (
            <li key={i} className="history-rounds__row">
              <span className="history-rounds__level">{roundLabel(i)}:</span>
              <span className="history-rounds__word">
                {round.w?.toUpperCase()}
              </span>
              {roundPoints(round) != null && (
                <b className="history-rounds__points">+{num(roundPoints(round)!)}</b>
              )}
              <span className="history-rounds__count">
                {w.total != null
                  ? `${w.all}/${w.total}`
                  : mySeat != null && w.others.length
                    ? t("history.foundRoom", { f: w.mine.length, n: w.all })
                    : w.all}
              </span>
              {round.w && (
                <button
                  type="button"
                  className="btn btn--xs history-rounds__see"
                  onClick={() => setBoard(i)}
                >
                  {t("history.seeAll")}
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </BabelPanel>
  );

  // BABEL: what each floor added to the score (its points × its
  // multipliers, as during the run), then what the end added (coins left,
  // no errors) up to the total
  const effects = computeEffects(babelCards);
  const floorPoints = floors.map((_, i) =>
    Math.round(
      runPoints(floors.slice(0, i + 1), effects) -
        runPoints(floors.slice(0, i), effects),
    ),
  );
  const floorsSum = floorPoints.reduce((a, b) => a + b, 0);
  const endBonus = breakdown ? breakdown.total - floorsSum : 0;
  const floorsPanel = floors.length > 0 && (
    <BabelPanel label={t("history.floors")} className="history-detail__panel">
      <ul className="babel-summary__rows history-floors">
        {floors.map((f, i) => (
          <li key={i} className={`babel-row ${f.boss ? "is-boss" : ""}`}>
            <span>
              {f.boss
                ? t("history.bossFloor")
                : f.bonus
                  ? t("history.bonusFloor")
                  : t("history.floor", { n: f.floor })}
              {rounds[i]?.w && (
                <>
                  {": "}
                  <em className="history-floors__word">
                    {rounds[i].w.toUpperCase()}
                  </em>
                </>
              )}{" "}
              <small>
                {[
                  t("history.floorWords", { count: f.wordsFound ?? 0 }),
                  ...(f.perfect ? [t("history.perfect")] : []),
                  // (a floor lost to a life: played again just below)
                  ...(f.passed === false && i < floors.length - 1
                    ? [t("history.lifeSpent")]
                    : []),
                ].join(" · ")}
              </small>
            </span>
            <b>+{num(floorPoints[i])}</b>
            {rounds[i]?.w && (
              <button
                type="button"
                className="btn btn--xs history-rounds__see"
                onClick={() => setBoard(i)}
              >
                {t("history.seeAll")}
              </button>
            )}
          </li>
        ))}
        {breakdown && endBonus !== 0 && (
          <li className="babel-row babel-row--sub">
            <span>
              {t("history.endBonus")}{" "}
              <small>{t("history.endBonusDetail")}</small>
            </span>
            <b>
              {endBonus > 0 ? "+" : ""}
              {num(endBonus)}
            </b>
          </li>
        )}
        <li className="babel-row babel-row--total">
          <span>{t("babel.summary.total")}</span>
          <b>{num(breakdown?.total ?? game.score)}</b>
        </li>
      </ul>
    </BabelPanel>
  );

  // The board's window: ‹ › (and the arrow keys) go to the round before /
  // after without closing it; BABEL also shows what that floor scored
  const boardStep = (dir: -1 | 1) => {
    if (board == null) return null;
    for (let j = board + dir; j >= 0 && j < rounds.length; j += dir)
      if (rounds[j]?.w && reachedRound(rounds[j])) return j;
    return null;
  };
  const prevBoard = boardStep(-1);
  const nextBoard = boardStep(1);
  const boardTitle = (i: number) => {
    const f = isBabel ? floors[i] : undefined;
    if (f?.boss) return t("history.bossFloor");
    if (f?.bonus) return t("history.bonusFloor");
    if (f) return t("history.floor", { n: f.floor });
    return roundLabel(i);
  };
  const boardModal = board != null && boardRound?.w && boardWords && (
    <BoardModal
      title={boardTitle(board)}
      points={
        isBabel ? (
          floorPoints[board] != null && (
            <>
              {t("history.floorPoints", { points: num(floorPoints[board]) })}
              {/* (the same floor twice: the one a life repeated) */}
              {floors[board]?.passed === false &&
                board < floors.length - 1 &&
                ` · ${t("history.lifeSpent")}`}
            </>
          )
        ) : // (INFINITO / CLÁSICO / SPRINT: what the level scored)
        roundPoints(boardRound) != null ? (
          t("history.floorPoints", { points: num(roundPoints(boardRound)!) })
        ) : null
      }
      onPrev={prevBoard != null ? () => setBoard(prevBoard) : null}
      onNext={nextBoard != null ? () => setBoard(nextBoard) : null}
      onClose={() => setBoard(null)}
    >
      <WordsBoard
        key={board}
        word={boardRound.w}
        difficulty={game.difficulty}
        language={game.language}
        mine={boardWords.mine}
        others={boardWords.others}
      />
    </BoardModal>
  );

  const seatsPanel = seats.length > 0 && (
    <BabelPanel label={t("history.players")} className="history-detail__panel">
      {noResult ? (
        <p className="friends-empty">{t("history.noResultHint")}</p>
      ) : (
        <ol className="history-seats">
          {seats.map((s) => (
            <li key={s.seat} className={s.seat === mySeat ? "is-me" : ""}>
              <span className="history-seats__place">{s.place ?? "–"}</span>
              <span className="history-seats__name">{s.name}</span>
              <span className="history-seats__score">
                {s.score.toLocaleString()}
              </span>
            </li>
          ))}
        </ol>
      )}
    </BabelPanel>
  );

  const babelTabs: { key: BabelTab; label: string }[] = [
    { key: "stats", label: t("history.tabs.stats") },
    { key: "rounds", label: t("history.tabs.rounds") },
    ...(babelCards.length
      ? [{ key: "cards" as const, label: t("history.tabs.cards") }]
      : []),
    ...(seats.length > 1
      ? [{ key: "players" as const, label: t("history.tabs.players") }]
      : []),
  ];

  return (
    <div className={`history-detail history-tone--${game.mode}`}>
      {boardModal}
      <HistoryHead
        game={game}
        date={date(game.started_at)}
        seat={mySeat}
        extra={game.mode === "daily" ? dailyExtra : null}
        note={
          game.mode === "daily"
            ? [game.word?.toUpperCase(), time].filter(Boolean).join(" · ") ||
              null
            : null
        }
      />

      {isBabel ? (
        <>
          <SegmentedTabs
            tabs={babelTabs}
            active={tab}
            onChange={setTab}
            className="history-detail__tabs"
          />
          {tab === "stats" && (
            <>
              {stats}
              {breakdown && (
                <BabelScoreBreakdown
                  score={breakdown}
                  results={floors}
                  cards={babelCards}
                  coins={null}
                  className="history-detail__panel"
                />
              )}
            </>
          )}
          {tab === "rounds" &&
            (floorsPanel || roundsPanel ? (
              // (each floor carries its round's word: one list)
              floorsPanel || roundsPanel
            ) : (
              <p className="friends-empty">{t("history.noWords")}</p>
            ))}
          {tab === "cards" && (
            <div className="history-detail__cards">
              <BabelOwnedCards split cards={babelCards} onPeek={setPeek} />
            </div>
          )}
          {tab === "players" && seatsPanel}
          {peek && (
            <BabelCardPeek
              cardId={peek.id}
              upgraded={peek.upgraded}
              power={peek.power}
              count={peek.count}
              spent={peek.spent}
              owned={babelCards}
              onClose={() => setPeek(null)}
            />
          )}
        </>
      ) : isArcade ? (
        <>
          <SegmentedTabs
            tabs={babelTabs}
            active={tab}
            onChange={setTab}
            className="history-detail__tabs"
          />
          {tab === "stats" && (
            <>
              {stats}
              {arcadeTotals ? (
                <ArcadeScoreBreakdown
                  totals={arcadeTotals}
                  score={game.score}
                  className="history-detail__panel"
                />
              ) : (
                // (saved when the game ends: one being played hasn't got it)
                <p className="friends-empty">
                  {t(`history.noBreakdown.${game.state}`)}
                </p>
              )}
            </>
          )}
          {tab === "rounds" &&
            (roundsPanel || (
              <p className="friends-empty">{t("history.noWords")}</p>
            ))}
          {tab === "players" && seatsPanel}
        </>
      ) : (
        <>
          {stats}
          {seatsPanel}
          {fiestaGames.length > 0 && (
            <BabelPanel
              label={t("history.fiestaGames")}
              className="history-detail__panel"
            >
              <ol className="history-fiesta">
                {fiestaGames.map((g, i) => (
                  <li key={i} className={g.winners.some((w) => w.me) ? "is-me" : ""}>
                    <span className="history-fiesta__game">
                      {t(`fiesta.games.${g.game}.name`, { defaultValue: g.game })}
                    </span>
                    <span className="history-fiesta__winner">
                      {g.team ? t("history.fiestaTeam") : g.winners.map((w) => w.name).join(" · ") || "–"}
                    </span>
                    <span className="history-fiesta__points">{g.points.toLocaleString()}</span>
                  </li>
                ))}
              </ol>
            </BabelPanel>
          )}
          {game.mode === "daily" && game.word ? (
            <WordsBoard
              word={game.word}
              difficulty={game.difficulty}
              language={game.language}
              mine={
                (rounds[0] && "f" in rounds[0] ? rounds[0].f : null) ?? null
              }
            />
          ) : (
            roundsPanel ||
            (game.mode !== "fiesta" && (
              <p className="friends-empty">{t("history.noWords")}</p>
            ))
          )}
        </>
      )}
    </div>
  );
}
