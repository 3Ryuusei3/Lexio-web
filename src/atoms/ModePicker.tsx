import { useTranslation } from "react-i18next";

import type { GameModeId } from "../modes/types";

/** Each mode's symbol on its tile */
export const MODE_SYMBOL: Partial<Record<GameModeId, string>> = {
  infinite: "∞",
  babel: "▲",
  daily: "☀",
};

/** Where each mode can be played */
const MODE_TAGS: Partial<Record<GameModeId, ("solo" | "room")[]>> = {
  infinite: ["solo", "room"],
  babel: ["solo", "room"],
  daily: ["solo"],
};
/** New modes: a "¡nuevo!" sticker on the tile's corner */
const NEW_MODES: GameModeId[] = ["babel"];

interface Props {
  onPick: (mode: GameModeId) => void;
  /** Today's challenge already played (once known) */
  dailyPlayed?: boolean;
}

/** Home, first step: what to play (then that mode's menu) */
export default function ModePicker({ onPick, dailyPlayed }: Props) {
  const { t } = useTranslation();
  return (
    <div className="mode-picker">
      <h2 className="mode-picker__title">{t("home.whatToPlay")}</h2>
      <div className="mode-picker__list">
        {(["infinite", "babel", "daily"] as GameModeId[]).map((m) => (
          <button
            key={m}
            type="button"
            className={`mode-tile mode-tile--${m}`}
            onClick={() => onPick(m)}
          >
            {NEW_MODES.includes(m) && (
              <span className="mode-tile__new">{t("home.tags.new")}</span>
            )}
            {m === "daily" && dailyPlayed === false && (
              <span className="mode-tile__new mode-tile__new--daily">
                {t("home.tags.pending")}
              </span>
            )}
            <span className="mode-tile__icon" aria-hidden="true">
              {MODE_SYMBOL[m]}
            </span>
            <span className="mode-tile__body">
              <span className="mode-tile__name">{t(`modes.${m}`)}</span>
              <span className="mode-tile__desc">{t(`home.modeDesc.${m}`)}</span>
              <span className="mode-tile__tags">
                {(MODE_TAGS[m] ?? []).map((tag) => (
                  <span key={tag} className={`mode-tile__tag mode-tile__tag--${tag}`}>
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
      <button type="button" className="btn btn--xs btn--ghost mode-head__back" onClick={onBack}>
        ‹ {joining ? t("common.back") : t("home.changeMode")}
      </button>
      {joining ? (
        <span className="mode-head__badge mode-head__badge--join">{t("home.joinRoom")}</span>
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
