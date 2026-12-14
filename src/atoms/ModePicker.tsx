import { useTranslation } from "react-i18next";

import type { GameModeId } from "../modes/types";
import useMobileLayout from "../hooks/useMobileLayout";
import { usePlayLanguage } from "../i18n/playLanguage";
import { MODE_TAGS, TAG_ICON } from "./modeTags";
import { useSavedGames } from "../utils/savedGame";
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

/** New modes: a "¡nuevo!" sticker on the tile's corner */
const NEW_MODES: GameModeId[] = ["arcade", "babel", "fiesta"];

interface Props {
  onPick: (mode: GameModeId) => void;
  /** Today's challenge already played (once known) */
  dailyPlayed?: boolean;
  /** Today's challenge already loaded (it can be played offline) */
  dailyReady?: boolean;
}

/** Home, first step: what to play (then that mode's menu) */
export default function ModePicker({ onPick, dailyPlayed, dailyReady }: Props) {
  const { t } = useTranslation();
  // No connection: FIESTA (rooms only) and a daily challenge not loaded yet
  // can't be played
  const online = useOnline();
  const needsServer = (m: GameModeId) =>
    !online && (m === "fiesta" || (m === "daily" && !dailyReady));
  // The daily challenge's word is Spanish: not offered in English (yet)
  const playLanguage = usePlayLanguage();
  const modes = (["arcade", "babel", "daily", "fiesta"] as GameModeId[]).filter(
    (m) => m !== "daily" || playLanguage !== "en",
  );
  // Phones: the short line (everything fits on one screen, "Mi usuario"
  // included)
  const isMobile = useMobileLayout();
  // Modes with a game saved (INFINITO's tile: also CLÁSICO's): their tag
  // asks to go on with it
  const saved = new Set<GameModeId>(useSavedGames().map((g) => g.gameMode));
  const hasSaved = (m: GameModeId) =>
    saved.has(m) || (m === "arcade" && saved.has("infinite"));
  return (
    <div className="mode-picker">
      <h2 className="mode-picker__title">{t("home.whatToPlay")}</h2>
      <div className="mode-picker__list">
        {/* INFINITO is the arcade; the old one is in its menu (CLÁSICO) */}
        {modes.map((m) => (
          <button
            key={m}
            type="button"
            className={`mode-tile mode-tile--${m} ${needsServer(m) ? "mode-tile--offline" : ""}`}
            onClick={() => onPick(m)}
            disabled={needsServer(m)}
          >
            {needsServer(m) ? (
              <span className="mode-tile__new mode-tile__new--offline">
                {t("offline.needsConnection")}
              </span>
            ) : hasSaved(m) ? (
              <span className="mode-tile__new mode-tile__new--saved">
                {t("home.tags.saved")}
              </span>
            ) : NEW_MODES.includes(m) && (
              <span className="mode-tile__new">
                {/* INFINITO isn't new: it was remade */}
                {t(m === "arcade" ? "home.tags.updated" : "home.tags.new")}
              </span>
            )}
            {m === "daily" && dailyPlayed === false && !needsServer(m) && (
              <span className="mode-tile__new mode-tile__new--daily">
                {t("home.tags.pending")}
              </span>
            )}
            <span className="mode-tile__icon" aria-hidden="true">
              {MODE_SYMBOL[m]}
            </span>
            <span className="mode-tile__body">
              <span className="mode-tile__name">{t(`modes.${m}`)}</span>
              <span className="mode-tile__desc">
                {isMobile ? t(`modes.hints.${m}`) : t(`home.modeDesc.${m}`)}
              </span>
              <span className="mode-tile__tags">
                {(MODE_TAGS[m] ?? []).map((tag) => (
                  <span
                    key={tag}
                    className={`mode-tile__tag mode-tile__tag--${tag}`}
                  >
                    {/* Quoted url(): inlined SVGs carry quotes and spaces */}
                    <span
                      className="mode-tile__tag-icon"
                      style={
                        { "--icon": `url("${TAG_ICON[tag]}")` } as React.CSSProperties
                      }
                      aria-hidden="true"
                    />
                    {t(`home.tags.${tag}`)}
                  </span>
                ))}
              </span>
            </span>
            <span className="mode-tile__chevron" aria-hidden="true">
              ›
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Menu of a mode: "‹ cambiar modo" and the mode's badge */
export function ModeHeader({
  mode,
  onBack,
  joining = false,
}: {
  mode: GameModeId;
  onBack: () => void;
  joining?: boolean;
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
        aria-label={joining ? t("common.back") : t("home.changeMode")}
        title={joining ? t("common.back") : t("home.changeMode")}
      >
        <span aria-hidden="true">‹</span>
        <span className="mode-head__back-label" aria-hidden="true">
          {joining ? t("common.back") : t("home.changeMode")}
        </span>
      </button>
      {joining ? (
        <span className="mode-head__badge mode-head__badge--join">
          {t("home.joinRoom")}
        </span>
      ) : (
        <span className={`mode-head__badge mode-head__badge--${mode}`}>
          <span className="mode-head__icon" aria-hidden="true">
            {MODE_SYMBOL[mode]}
          </span>
          {t(`modes.${mode}`)}
        </span>
      )}
    </div>
  );
}
