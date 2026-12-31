import { useTranslation } from "react-i18next";

import BabelCard from "../../atoms/BabelCard";
import { CARD_BY_ID } from "../../modes/babel/cards";
import useBabelStore from "../../store/useBabelStore";
import BabelStage from "./BabelStage";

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
  return (
    <BabelStage
      className="babel-scissors"
      label={t("babel.power.scissorsTitle")}
      title={t("babel.power.scissorsTitle")}
      tone="pact"
      onClose={onClose}
      actions={
        <div className="babel-stage__choices">
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            {t("babel.power.change")}
          </button>
          <button type="button" className="btn btn--babel" onClick={onAccept} autoFocus>
            {t("babel.power.accept")}
          </button>
        </div>
      }
    >
      <div className="babel-stage__card">
        <BabelCard cardId={cardId} power={cuts ? 0.5 : 1} variant="tall" />
      </div>
      <p className="babel-stage__text">
        {cuts ? t("babel.power.scissorsCut") : t("babel.power.scissorsNoCut")}
      </p>
    </BabelStage>
  );
}
