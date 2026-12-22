import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import type { GameModeId } from "../modes/types";
import useMobileLayout from "../hooks/useMobileLayout";
import { usePlayLanguage } from "../i18n/playLanguage";
import { MODE_TAGS, TAG_ICON } from "./modeTags";
import { useSavedGames, type PausableMode, type SavedGame } from "../utils/savedGame";
import { savedPoints, savedWhere } from "../utils/savedGameInfo";
import { useOnline } from "../utils/online";

const stroke = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 3.2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

/** Each mode's symbol on its tile: thick, simple shapes like the cards'
 *  icons (24×24, in currentColor) */
const INFINITY_SYMBOL = (
  <svg viewBox="0 0 24 24" className="mode-icon">
    <path
      {...stroke}
      d="M12 12c-2.2-3.1-3.9-4.6-6-4.6a4.6 4.6 0 0 0 0 9.2c2.1 0 3.8-1.5 6-4.6s3.9-4.6 6-4.6a4.6 4.6 0 0 1 0 9.2c-2.1 0-3.8-1.5-6-4.6z"
    />
  </svg>
);

export const MODE_SYMBOL: Partial<Record<GameModeId, React.ReactNode>> = {
  arcade: INFINITY_SYMBOL,
  // INFINITO CLÁSICO: an empty hourglass (level after level, until the
  // clock beats you)
  infinite: (
    <svg viewBox="0 0 24 24" className="mode-icon">
      <path
        {...stroke}
        strokeWidth={3}
        d="M5 2.8h14M5 21.2h14M7 3v2.2C7 9 12 9.6 12 12s-5 3-5 6.8V21M17 3v2.2C17 9 12 9.6 12 12s5 3 5 6.8V21"
      />
    </svg>
  ),
  babel: (
    <svg viewBox="0 0 24 24" className="mode-icon">
      <path {...stroke} fill="currentColor" d="M12 4 21 19.5H3z" />
    </svg>
  ),
  // A bolt, two dashes behind it: against the clock
  sprint: (
    <svg viewBox="0 0 24 24" className="mode-icon">
      <path {...stroke} strokeWidth={2.4} fill="currentColor" d="M15.6 2.6 7.8 13.2h5L10.6 21.4 19.4 10h-5.2z" />
      <path {...stroke} strokeWidth={3} d="M2.6 8.4h4.2M2.6 17h3.4" />
    </svg>
  ),
  // A party popper: four rays fanning out of its mouth (like the daily
  // sun's)
  fiesta: (
    <svg viewBox="0 0 24 24" className="mode-icon">
      <path {...stroke} strokeWidth={2.4} fill="currentColor" d="M2.6 21.4 6.4 11.4l6.2 6.2z" />
      <path
        {...stroke}
        strokeWidth={3}
        d="M16.4 14.8l4 .3M15.5 10.9l3.5-2M12.6 8.2l1.7-3.6M8.7 7.7l-.7-3.9"
      />
    </svg>
  ),
  daily: (
    <svg viewBox="0 0 24 24" className="mode-icon">
      <circle cx="12" cy="12" r="4.6" fill="currentColor" />
      <path
        {...stroke}
        strokeWidth={3.2}
        d="M12 2.2v2.2M12 19.6v2.2M2.2 12h2.2M19.6 12h2.2M5.1 5.1l1.5 1.5M17.4 17.4l1.5 1.5M5.1 18.9l1.5-1.5M17.4 6.6l1.5-1.5"
      />
    </svg>
  ),
};

/** Home's modes as big tiles, in order (a new mode: one more here) */
const TILE_MODES: GameModeId[] = ["arcade", "babel", "sprint"];

/** Solo / group, each with its icon, outlined in the mode's colour */
function ModeTags({ mode }: { mode: GameModeId }) {
  const { t } = useTranslation();
  return (
    <span className="mode-tile__tags">
      {(MODE_TAGS[mode] ?? []).map((tag) => (
        <span key={tag} className={`mode-tile__tag mode-tile__tag--${tag}`}>
          {/* Quoted url(): inlined SVGs carry quotes and spaces */}
          <span
            className="mode-tile__tag-icon"
            style={{ "--icon": `url("${TAG_ICON[tag]}")` } as React.CSSProperties}
            aria-hidden="true"
          />
          {t(`home.tags.${tag}`)}
        </span>
      ))}
    </span>
  );
}

/**
 * Phones: a mode as one wide row (icon, name, line). Its button is always on
 * the right, in the same place: JUGAR outlined, or SEGUIR in the mode's
 * colour with a game put aside; none (an arrow) when there's nothing to play.
 */
export function ModeRow({
  mode,
  desc,
  action,
  sticker,
  offline = false,
  onClick,
  onResume,
  resuming = false,
}: {
  mode: GameModeId;
  desc: string;
  /** Text of its button (none: an arrow) */
  action?: string;
  /** Tag hanging from its corner */
  sticker?: string;
  offline?: boolean;
  onClick: () => void;
  /** With a saved game: its button goes straight on with it (the rest of the
   *  row opens the mode's menu) */
  onResume?: () => void;
  resuming?: boolean;
}) {
  const { t } = useTranslation();
  const withAction = !!action && !offline;
  return (
    <div className={`home-mode-row home-mode--${mode}`}>
      {sticker && <span className="home-mode__sticker">{sticker}</span>}
      <button
        type="button"
        className={`home-row ${withAction ? "has-action" : ""} ${offline ? "is-offline" : ""}`}
        disabled={offline}
        onClick={onClick}
      >
        <span className="home-row__icon" aria-hidden="true">
          {MODE_SYMBOL[mode]}
        </span>
        <span className="home-row__text">
          <span className="home-row__name">{t(`modes.${mode}`)}</span>
          <span className="home-row__desc">{offline ? t("offline.needsConnection") : desc}</span>
        </span>
        {!withAction ? (
          <span className="home-row__arrow" aria-hidden="true">
            ›
          </span>
        ) : (
          !onResume && <span className="home-mode__action">{action}</span>
        )}
      </button>
      {withAction && onResume && (
        <button
          type="button"
          className="home-mode__action is-resume"
          disabled={resuming}
          aria-label={`${action}: ${t(`modes.${mode}`)}`}
          onClick={onResume}
        >
          {action}
        </button>
      )}
    </div>
  );
}

interface Props {
  onPick: (mode: GameModeId) => void;
  /** SEGUIR on a mode's tile: straight on with its saved game */
  onResume: (mode: PausableMode) => void;
  /** SEGUIR on INFINITO's tile with CLÁSICO's saved too: which one */
  onChooseSaved: () => void;
  resuming?: boolean;
  /** Desktop: the grid's last tile (joining a room) */
  lastTile?: ReactNode;
  /** Today's challenge already played (once known) */
  dailyPlayed?: boolean;
  /** Today's challenge already loaded (it can be played offline) */
  dailyReady?: boolean;
}

/**
 * Home, first step: what to play (then that mode's menu). Every tile (a row
 * on phones) has its button always in the same place: JUGAR outlined, or SEGUIR
 * in the mode's colour with a game of it put aside (its line says where it
 * was), so nothing moves with zero, one or three saved games.
 */
export default function ModePicker({
  onPick,
  onResume,
  onChooseSaved,
  resuming = false,
  lastTile,
  dailyPlayed,
  dailyReady,
}: Props) {
  const { t, i18n } = useTranslation();
  // No connection: FIESTA (rooms only) and a daily challenge not loaded yet
  // can't be played
  const online = useOnline();
  const needsServer = (m: GameModeId) =>
    !online && (m === "fiesta" || (m === "daily" && !dailyReady));
  // The daily challenge's word is Spanish: not offered in English (yet)
  const withDaily = usePlayLanguage() !== "en";
  const isMobile = useMobileLayout();
  const allSaved = useSavedGames();
  // A mode's saved games (INFINITO's tile: CLÁSICO's too)
  const savedOf = (m: GameModeId) =>
    allSaved.filter((g) => g.gameMode === m || (m === "arcade" && g.gameMode === "infinite"));

  const where = (g: SavedGame) => {
    const at = savedWhere(g);
    const text = `${t(at.label)} ${at.value}`;
    return g.gameMode === "infinite" ? `${t("modes.infinite")} · ${text}` : text;
  };
  const savedLine = (saved: SavedGame[]) =>
    saved.length > 1 ? t("home.savedCount", { count: saved.length }) : where(saved[0]);
  // Computers have two lines: both games, or the one and its points
  const savedLines = (saved: SavedGame[]) => {
    const second =
      saved.length > 1
        ? where(saved[1])
        : t("home.points", {
            points: new Intl.NumberFormat(i18n.language).format(savedPoints(saved[0])),
          });
    return (
      <>
        {where(saved[0])}
        <br />
        {second}
      </>
    );
  };

  const modes: GameModeId[] = [...TILE_MODES, ...(withDaily ? (["daily"] as const) : []), "fiesta"];
  const isPending = (m: GameModeId) => m === "daily" && dailyPlayed === false && !needsServer(m);
  const resume = (saved: SavedGame[]) =>
    saved.length > 1 ? onChooseSaved() : onResume(saved[0].gameMode);

  const row = (m: GameModeId) => {
    const saved = savedOf(m);
    const played = m === "daily" && !!dailyPlayed;
    return (
      <ModeRow
        key={m}
        mode={m}
        desc={saved.length ? savedLine(saved) : t(played ? "home.dailyPlayed" : `home.short.${m}`)}
        action={played ? undefined : t(saved.length ? "home.resume" : "home.play")}
        sticker={isPending(m) ? t("home.tags.pending") : undefined}
        offline={needsServer(m)}
        onClick={() => onPick(m)}
        onResume={saved.length ? () => resume(saved) : undefined}
        resuming={resuming}
      />
    );
  };

  const tile = (m: GameModeId) => {
    const saved = savedOf(m);
    const offline = needsServer(m);
    return (
      <div key={m} className={`home-mode home-mode--${m} ${offline ? "is-offline" : ""}`}>
        {(offline || isPending(m)) && (
          <span className={`home-mode__sticker ${offline ? "home-mode__sticker--offline" : ""}`}>
            {t(offline ? "offline.needsConnection" : "home.tags.pending")}
          </span>
        )}
        <button
          type="button"
          className="home-mode__open"
          disabled={offline}
          onClick={() => onPick(m)}
        >
          <span className="home-mode__icon" aria-hidden="true">
            {MODE_SYMBOL[m]}
          </span>
          <span className="home-mode__text">
            <span className="home-mode__name">{t(`modes.${m}`)}</span>
            <span className="home-mode__desc">
              {saved.length
                ? savedLines(saved)
                : t(m === "daily" && dailyPlayed ? "home.dailyPlayed" : `home.modeDesc.${m}`)}
            </span>
            <ModeTags mode={m} />
          </span>
          {!saved.length && <span className="home-mode__action">{t("home.play")}</span>}
        </button>
        {saved.length > 0 && (
          <button
            type="button"
            className="home-mode__action is-resume"
            disabled={resuming}
            aria-label={`${t("home.resume")}: ${t(`modes.${m}`)}`}
            onClick={() => resume(saved)}
          >
            {t("home.resume")}
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="mode-picker">
      <h2 className="mode-picker__title">{t("home.whatToPlay")}</h2>
      {/* Phones: one mode per row; computers: a tile each */}
      <div className="mode-picker__list">
        {modes.map(isMobile ? row : tile)}
        {!isMobile && lastTile}
      </div>
    </div>
  );
}

/** Menu of a mode: "‹ cambiar modo" and the mode's badge */
export function ModeHeader({
  mode,
  onBack,
}: {
  mode: GameModeId;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="mode-head">
      {/* Desktop: just the arrow, on the box's corner (the label stays for
          screen readers and as its tooltip) */}
      <button
        type="button"
        className="btn btn--xs btn--ghost mode-head__back"
        onClick={onBack}
        aria-label={t("home.changeMode")}
        title={t("home.changeMode")}
      >
        <span aria-hidden="true">‹</span>
        <span className="mode-head__back-label" aria-hidden="true">
          {t("home.changeMode")}
        </span>
      </button>
      <span className={`mode-head__badge mode-head__badge--${mode}`}>
        <span className="mode-head__icon" aria-hidden="true">
          {MODE_SYMBOL[mode]}
        </span>
        {t(`modes.${mode}`)}
      </span>
    </div>
  );
}
