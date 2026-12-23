import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import { MODE_SYMBOL } from "./modeSymbols";
import closeIcon from "../assets/close.svg";

/** CLÁSICO in three short tiles, each with its drawing */
const FEATURES: { key: string; icon: React.ReactNode }[] = [
  {
    // Steps going up
    key: "levels",
    icon: <path d="M3 20h5v-5h5v-5h5V5h3" />,
  },
  {
    // A crossed-out layer: no eras nor rules
    key: "noEras",
    icon: (
      <>
        <path d="M12 4 3 9l9 5 9-5-9-5z" />
        <path d="M3 14l9 5 9-5" />
        <path d="M4 4l16 16" />
      </>
    ),
  },
  {
    // Two people: alone or in a room
    key: "rooms",
    icon: (
      <>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" />
        <path d="M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.4c2.1.8 3.5 2.9 3.5 5.6" />
      </>
    ),
  },
];

/** What CLÁSICO is, short: its symbol and line, and three tiles (the modal's
 *  body on phones; on desktop, INFINITO's CLÁSICO tab) */
export function ClassicModeInfo({ withTitle = false }: { withTitle?: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="classic-info">
      <div className="classic-info__head">
        <span className="classic-info__icon" aria-hidden="true">
          {MODE_SYMBOL.infinite}
        </span>
        <div className="classic-info__titles">
          {withTitle && <h2 className="classic-info__title">{t("arcade.classicTitle")}</h2>}
          <p className="classic-info__tagline">{t("arcade.classicTagline")}</p>
        </div>
      </div>
      <ul className="classic-info__features">
        {FEATURES.map((f) => (
          <li key={f.key} className="classic-info__feature">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {f.icon}
            </svg>
            <b>{t(`arcade.classicFeatures.${f.key}.title`)}</b>
            <span>{t(`arcade.classicFeatures.${f.key}.text`)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * INFINITO's menu on phones: the old infinite is still there as CLÁSICO. A
 * notice with what it is before switching to it (its ranking shows in its
 * menu).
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
        <ClassicModeInfo withTitle />
        <button type="button" className="btn btn--classic" onClick={onPlay}>
          {t("arcade.classicPlay")}
        </button>
      </div>
    </div>,
    document.body,
  );
}
