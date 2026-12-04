import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import { MODE_SYMBOL } from "./ModePicker";
import closeIcon from "../assets/close.svg";

/** What the classic game is (and isn't), one line each */
const CLASSIC_POINTS = ["levels", "goal", "time", "noEras", "ranking", "rooms"];

/**
 * INFINITO's menu: the old infinite is still there as CLÁSICO. A notice
 * with what it is before switching to it (its ranking shows in its menu).
 */
export default function ClassicModeModal({
  isOpen,
  onClose,
  onPlay,
}: {
  isOpen: boolean;
  onClose: () => void;
  onPlay: () => void;
}) {
  const { t } = useTranslation();
  if (!isOpen) return null;
  return createPortal(
    <div className="modal open" onClick={onClose} role="presentation">
      <div
        className="modal__content back-home-modal classic-modal"
        onClick={(e) => e.stopPropagation()}
        role="alertdialog"
        aria-modal="true"
        aria-label={t("arcade.classicTitle")}
      >
        <button
          type="button"
          className="modal__close btn btn--lost btn--xs"
          onClick={onClose}
          aria-label={t("common.close")}
        >
          <img src={closeIcon} alt="" width={16} height={16} />
        </button>
        <div className="v-section gap-2xs">
          <span className="classic-modal__icon" aria-hidden="true">
            {MODE_SYMBOL.infinite}
          </span>
          <h2 className="classic-modal__title">{t("arcade.classicTitle")}</h2>
          <p className="modal__text">{t("arcade.classicText")}</p>
        </div>
        <ul className="classic-modal__list">
          {CLASSIC_POINTS.map((k) => (
            <li key={k}>{t(`arcade.classicPoints.${k}`)}</li>
          ))}
        </ul>
        <button type="button" className="btn btn--classic" onClick={onPlay}>
          {t("arcade.classicPlay")}
        </button>
      </div>
    </div>,
    document.body,
  );
}
