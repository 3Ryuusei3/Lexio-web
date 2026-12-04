import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

/**
 * INFINITO's menu: the old infinite is still there as CLÁSICO (same rules,
 * its own ranking). A notice before switching to it.
 */
export default function ClassicModeModal({
  isOpen,
  onClose,
  onPlay,
  onRanking,
}: {
  isOpen: boolean;
  onClose: () => void;
  onPlay: () => void;
  onRanking: () => void;
}) {
  const { t } = useTranslation();
  if (!isOpen) return null;
  return createPortal(
    <div className="modal open" onClick={onClose} role="presentation">
      <div
        className="modal__content back-home-modal classic-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t("arcade.classicTitle")}
      >
        <div className="v-section gap-2xs">
          <h2 className="won">{t("arcade.classicTitle")}</h2>
          <p className="back-home-modal__hint">{t("arcade.classicText")}</p>
        </div>
        <div className="v-section gap-sm w100">
          <div className="h-section gap-xs w100 back-home-modal__choices">
            <button type="button" className="btn" onClick={onPlay}>
              {t("arcade.classicPlay")}
            </button>
            <button type="button" className="btn btn--sta" onClick={onRanking}>
              {t("arcade.classicRanking")}
            </button>
          </div>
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
