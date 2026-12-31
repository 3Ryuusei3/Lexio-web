import { useEffect } from "react";
import { useTranslation } from "react-i18next";

import BabelCard from "../../atoms/BabelCard";
import { CARD_BY_ID } from "../../modes/babel/cards";
import BabelStage from "./BabelStage";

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

  const kind = CARD_BY_ID[cardId]?.kind ?? "advantage";
  const title = t(kind === "relic" ? "babel.picked.relic" : "babel.picked.title");
  return (
    // (the ribbon in the card's colour: the card itself carries its name)
    <BabelStage
      key={`${cardId}:${resultKey}`}
      className="babel-picked"
      label={title}
      title={title}
      tone={kind === "relic" ? "gold" : kind}
      onClose={onClose}
    >
      <div className="babel-stage__card">
        <span className="babel-chest__burst" aria-hidden="true" />
        <BabelCard cardId={cardId} variant="tall" />
      </div>
      {/* (alone: no votes) */}
      {voters > 0 && (
        <p className="babel-picked__votes">
          {votes > 0
            ? t("babel.picked.votes", { count: votes, total: voters })
            : t("babel.picked.random")}
        </p>
      )}
    </BabelStage>
  );
}
