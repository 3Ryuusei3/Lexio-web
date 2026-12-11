import { Dispatch, SetStateAction, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { getMechanicInfo } from "../constant/mechanics";
import closeIcon from "../assets/close.svg";

interface MechanicsModalProps {
  isOpen: boolean;
  setModalOpen: Dispatch<SetStateAction<boolean>>;
  mechanicType: string;
  /** Its main button does this (and closes it); the backdrop and ✕ only close */
  onUnderstood?: () => void;
  /** Over the chip (e.g. «¡RETO NUEVO!») and the main button's text */
  kicker?: string;
  primaryLabel?: string;
}

/**
 * A challenge's card (fake, hidden, dark…): its chip, an example with the
 * game's tiles, and three short rows: what it does, how to spot it and when
 * it is revealed. Same name as the chip that opened it.
 */
export default function MechanicsModal({
  isOpen,
  setModalOpen,
  mechanicType,
  onUnderstood,
  kicker,
  primaryLabel,
}: MechanicsModalProps) {
  const { t } = useTranslation();
  const handleClose = () => setModalOpen(false);
  // REVELAR: the example as it looks once the challenge is revealed
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    if (isOpen) setRevealed(false);
  }, [isOpen, mechanicType]);

  if (!isOpen) return null;
  const info = getMechanicInfo(mechanicType);
  if (!info) return null;
  const k = info.key;

  return createPortal(
    <div className="modal open" onClick={handleClose} role="presentation">
      <div
        className="modal__content mechanic-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t(`mechanicInfo.${k}.name`)}
      >
        <button
          type="button"
          className="modal__close btn btn--lost btn--xs"
          onClick={handleClose}
          aria-label={t("common.close")}
        >
          <img src={closeIcon} alt="close" width={16} height={16} />
        </button>
        {kicker && <span className="mechanic-card__kicker">{kicker}</span>}
        <span className={`howto-chip howto-chip--${k}`}>{t(`mechanicChips.${k}.short`)}</span>
        <h2 className="won">{t(`mechanicInfo.${k}.name`)}</h2>
        <div
          key={revealed ? "revealed" : "hidden"}
          className={`mechanic-card__example ${revealed ? "is-revealed" : ""}`}
        >
          {revealed && info.revealed ? info.revealed : info.example}
        </div>
        {info.revealed && (
          <button
            type="button"
            className={`btn btn--xs mechanic-card__reveal ${revealed ? "is-on" : ""}`}
            onClick={() => setRevealed((r) => !r)}
            aria-pressed={revealed}
          >
            {revealed ? t("mechanicInfo.hide") : t("mechanicInfo.reveal")}
          </button>
        )}
        {/* Short: what it does (big) and when it goes away (small); the
            example above shows how it looks */}
        <p className="mechanic-card__what">{t(`mechanicInfo.${k}.what`)}</p>
        <p className="mechanic-card__when">
          <small>{t("mechanicInfo.when")}</small> {t(`mechanicInfo.${k}.when`)}
        </p>
        <div className="modal__footer">
          <button
            type="button"
            onClick={() => {
              handleClose();
              onUnderstood?.();
            }}
            className="btn modal__primary"
            autoFocus={!!onUnderstood}
          >
            {primaryLabel ?? t("common.understood")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
