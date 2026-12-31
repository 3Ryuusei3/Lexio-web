import { useState } from "react";
import { useTranslation } from "react-i18next";

import Drawer from "../../atoms/Drawer";
import Modal from "../../atoms/Modal";
import useMobileLayout from "../../hooks/useMobileLayout";
import { cardRows } from "../../modes/babel/cardGains";
import type { RunCards } from "../../modes/babel/cardGains";
import useRunCards from "../../modes/babel/useRunCards";
import BabelCardGains from "./BabelCardGains";
import { BabelCardDetail } from "./BabelCardPeek";

/**
 * TUS CARTAS while playing: each card with what it has given so far. On a
 * phone, a drawer, and a tap opens the card in another; on a computer, a
 * window as big as the screen: the list, and beside it the card chosen with
 * its numbers. At the end of the run (computers), the same window with all
 * they gave.
 */
export default function BabelCardsModal({
  open,
  onClose,
  newCardId,
  cardId,
  run,
}: {
  open: boolean;
  onClose: () => void;
  /** Card just picked: tagged NUEVA */
  newCardId?: string | null;
  /** The card to open it on (computers) */
  cardId?: string | null;
  /** A run that has ended; without it, the one being played */
  run?: RunCards;
}) {
  if (!open) return null;
  return <CardsWindow key={cardId} onClose={onClose} newCardId={newCardId} cardId={cardId} ended={run} />;
}

function CardsWindow({
  onClose,
  newCardId,
  cardId,
  ended,
}: {
  onClose: () => void;
  newCardId?: string | null;
  cardId?: string | null;
  ended?: RunCards;
}) {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const live = useRunCards();
  const run = ended ?? live;
  const [picked, setPicked] = useState(cardId ?? null);
  const rows = cardRows(run, "points");
  const title = t("babel.tabs.owned", { n: rows.length });
  if (isMobile)
    return (
      <Drawer className="babel-cards-drawer" title={title} onClose={onClose}>
        <BabelCardGains run={run} descriptions newCardId={newCardId} />
      </Drawer>
    );
  const row = rows.find((r) => r.id === picked) ?? rows[0];
  return (
    <Modal className="babel-cards-screen" label={title} onClose={onClose}>
      <h2 className="highlight">{title}</h2>
      <div className={`babel-cards-screen__body ${row ? "" : "is-empty"}`}>
        <BabelCardGains run={run} descriptions newCardId={newCardId} selectedId={row?.id} onSelect={setPicked} />
        {row && (
          <section className="babel-cards-screen__card" aria-live="polite">
            <BabelCardDetail row={row} run={run} variant="tall" />
          </section>
        )}
      </div>
    </Modal>
  );
}
