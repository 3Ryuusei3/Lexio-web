import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import { MODE_SYMBOL } from "./ModePicker";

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
        <div className="v-section gap-2xs">
          <span className="classic-modal__icon" aria-hidden="true">
            {MODE_SYMBOL.infinite}
          </span>
          <h2 className="classic-modal__title">{t("arcade.classicTitle")}</h2>
          <p className="back-home-modal__hint">{t("arcade.classicText")}</p>
        </div>
        <ul className="classic-modal__list">
          {CLASSIC_POINTS.map((k) => (
            <li key={k}>{t(`arcade.classicPoints.${k}`)}</li>
          ))}
        </ul>
        <div className="v-section gap-sm w100">
          <button type="button" className="btn btn--classic" onClick={onPlay}>
            {t("arcade.classicPlay")}
          </button>
          <button
            type="button"
            className="btn btn--sm btn--ghost mx-auto back-home-modal__cancel"
            onClick={onClose}
          >
            {t("common.cancel")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
