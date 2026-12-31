import { useState } from "react";
import { useTranslation } from "react-i18next";

import BabelCardsModal from "../components/babel/BabelCardsModal";
import useMobileLayout from "../hooks/useMobileLayout";
import { useCardCount } from "../modes/babel/useEventRewards";
import useBabelStore from "../store/useBabelStore";
import releaseFocus from "../utils/releaseFocus";

/**
 * TUS CARTAS, always in the same place between floors (asked for by the
 * user, like the tower's): phones, in the bottom bar beside the tower;
 * computers, in the top left corner, after the mode's symbol (on the right
 * it covered the ribbon). At the end the run's screen has its own.
 */
export default function BabelCardsButton() {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const [open, setOpen] = useState(false);
  const n = useCardCount();
  const finished = useBabelStore((s) => s.phase === "finished" || s.finished);
  if (finished) return null;
  const label = t("babel.tabs.owned", { n });
  return (
    <>
      <button
        type="button"
        className={isMobile ? "babel-nav-arrow babel-tower-btn babel-cards-btn" : "back-control back-control--corner btn btn--xs babel-cards-btn"}
        onClick={(e) => {
          releaseFocus(e);
          setOpen(true);
        }}
        aria-label={label}
        title={label}
      >
        {/* Two cards, one over the other */}
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M8.5 5.5 16 3.6l3.6 13.6-3.4.9M4 7.5h9.5v13H4z" />
        </svg>
        {isMobile ? <i aria-hidden="true">{n}</i> : <span>{label}</span>}
      </button>
      <BabelCardsModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}
