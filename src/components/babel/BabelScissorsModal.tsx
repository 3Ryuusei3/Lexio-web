import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import BabelCard from "../../atoms/BabelCard";
import { CARD_BY_ID } from "../../modes/babel/cards";
import useBabelStore from "../../store/useBabelStore";

/** A pact picked (or bought) with Tijeras waiting: it asks first */
export const asksScissors = (cardId: string | null | undefined) =>
  !!cardId && useBabelStore.getState().scissorsPending && CARD_BY_ID[cardId]?.kind === "pact";

/**
 * Tijeras waiting and a pact about to be taken: how it would come (half the
 * punishment, the same multiplier) or that it can't be cut (taken whole,
 * the scissors kept), and accept it or go back and change.
 */
export default function BabelScissorsModal({
  cardId,
  onAccept,
  onClose,
}: {
  cardId: string | null;
  onAccept: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  if (!cardId) return null;
  const cuts = !!CARD_BY_ID[cardId]?.scalable;
  return createPortal(
    <div className="modal open" onClick={onClose} role="presentation">
      <div
        className="modal__content babel-scissors-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t("babel.power.scissorsTitle")}
      >
        <h2 className="won">✂ {t("babel.power.scissorsTitle")}</h2>
        <BabelCard cardId={cardId} power={cuts ? 0.5 : 1} variant="wide" />
        <p className="babel-scissors-modal__text">
          {cuts ? t("babel.power.scissorsCut") : t("babel.power.scissorsNoCut")}
        </p>
        <div className="babel-scissors-modal__actions">
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            {t("babel.power.change")}
          </button>
          <button type="button" className="btn btn--babel" onClick={onAccept} autoFocus>
            {t("babel.power.accept")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
