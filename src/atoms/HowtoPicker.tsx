/**
 * In a room: "CÓMO JUGAR" lets you pick which walkthrough to see, the game
 * in general (LEXIO) or the room's mode.
 */
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import closeIcon from "../assets/close.svg";
import { highlightHowto, type HowtoMode } from "../utils/howtoSeen";
import { MODE_SYMBOL } from "./modeSymbols";

const LEXIO_ICON = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" d="M6 5l12 14M18 5 6 19" />
  </svg>
);
const COLOR: Record<HowtoMode, string> = {
  lexio: "#c88efe",
  arcade: "#ffcc1f",
  infinite: "#d97a45",
  babel: "#ff9d3d",
  daily: "#1ae940",
  fiesta: "#f85091",
  sprint: "#1dffee",
};

export default function HowtoPicker({
  mode,
  onPick,
  onClose,
}: {
  mode: HowtoMode;
  onPick: (m: HowtoMode) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const options: [HowtoMode, string, string][] = [
    ["lexio", "LEXIO", t("onboarding.common.room.lexio")],
    [mode, t(`modes.${mode}`), t("onboarding.common.room.mode")],
  ];
  return createPortal(
    <div className="modal open" onClick={onClose} role="presentation">
      <div
        className="modal__content howto-picker"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t("onboarding.common.room.title")}
      >
        <button type="button" className="modal__close btn btn--lost btn--xs" onClick={onClose} aria-label={t("common.close")}>
          <img src={closeIcon} alt="" width={16} height={16} />
        </button>
        <h2 className="won">{t("onboarding.common.room.title")}</h2>
        <div className="howto-picker__list">
          {options.map(([m, name, desc]) => (
            <button
              key={m}
              type="button"
              className={`howto-picker__item ${highlightHowto(m) ? "is-new" : ""}`}
              style={{ "--mc": COLOR[m] } as React.CSSProperties}
              onClick={() => onPick(m)}
            >
              <i aria-hidden="true">{m === "lexio" ? LEXIO_ICON : MODE_SYMBOL[m]}</i>
              <span>
                <b>{name}</b>
                <small>{desc}</small>
              </span>
              <em aria-hidden="true">›</em>
            </button>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
}
