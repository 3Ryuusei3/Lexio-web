import { useEffect } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import BabelCard from "../../atoms/BabelCard";
import { CARD_BY_ID } from "../../modes/babel/cards";

interface Props {
  /** The card the vote chose; null: closed */
  cardId: string | null;
  votes: number;
  voters: number;
  /** Changes for every new pick (the same card twice still shows) */
  resultKey?: number;
  onClose: () => void;
}

/** How long it stays if nobody closes it */
const AUTO_CLOSE_MS = 6000;

/** Rooms: the card the vote chose, on every screen, with its votes */
export default function BabelPickedModal({ cardId, votes, voters, resultKey, onClose }: Props) {
  const { t } = useTranslation();
  useEffect(() => {
    if (!cardId) return;
    const id = setTimeout(onClose, AUTO_CLOSE_MS);
    return () => clearTimeout(id);
    // (a new pick starts its own time)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardId, resultKey]);
  if (!cardId) return null;

  return createPortal(
    <div className="modal open" onClick={onClose} role="presentation">
      <div
        className="modal__content babel-chest babel-picked"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t("babel.picked.title")}
      >
        <div className="babel-chest__burst" aria-hidden="true" />
        {/* The heading in a ribbon of the card's colour (the card itself
            carries its name) */}
        <h2 className={`babel-picked__kicker babel-picked__kicker--${CARD_BY_ID[cardId]?.kind ?? "advantage"}`}>
          {t(CARD_BY_ID[cardId]?.kind === "relic" ? "babel.picked.relic" : "babel.picked.title")}
        </h2>
        <div className="babel-chest__card babel-picked__card">
          <BabelCard cardId={cardId} />
        </div>
        {/* (alone: no votes) */}
        {voters > 0 && (
          <p className="babel-picked__votes">
            {votes > 0
              ? t("babel.picked.votes", { count: votes, total: voters })
              : t("babel.picked.random")}
          </p>
        )}
        <button type="button" className="btn btn--babel" autoFocus onClick={onClose}>
          {t("common.close")}
        </button>
      </div>
    </div>,
    document.body,
  );
}
