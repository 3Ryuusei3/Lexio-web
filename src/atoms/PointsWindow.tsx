/** The window that tells where some points come from (a floor's, a run's, a
 *  word's): the title, its lines and a cross; Esc or outside close it too */
import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import closeIcon from "../assets/close.svg";

export default function PointsWindow({
  title,
  className = "",
  onClose,
  children,
}: {
  title: string;
  className?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);
  return createPortal(
    <div className="modal open" onClick={onClose} role="presentation">
      <div
        className={`modal__content babel-cards-modal babel-floor-detail ${className}`}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <button type="button" className="modal__close btn btn--lost btn--xs" onClick={onClose} aria-label={t("common.close")}>
          <img src={closeIcon} alt="" width={16} height={16} />
        </button>
        <h2 className="highlight">{title}</h2>
        <div className="babel-cards-modal__body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
