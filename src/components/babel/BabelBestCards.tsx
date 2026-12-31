/**
 * BABEL's end on a computer: over the ranking, the cards that gave most, with
 * their points, and the way to all of them, in the big window of TUS CARTAS.
 * (The whole list in half a screen had no room: the user.)
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { BabelMini } from "../../atoms/BabelCard";
import Chevron from "../../atoms/Chevron";
import { cardRows, type RunCards } from "../../modes/babel/cardGains";
import useGainText from "../../modes/babel/useGainText";
import BabelCardsModal from "./BabelCardsModal";

const BEST = 3;

export default function BabelBestCards({ run }: { run: RunCards }) {
  const { t } = useTranslation();
  const { signed } = useGainText();
  const [open, setOpen] = useState(false);
  const rows = cardRows(run, "points");
  if (!rows.length) return null;
  const best = rows.filter((r) => r.card && r.gain.points > 0).slice(0, BEST);
  return (
    <>
      <button type="button" className="babel-best" onClick={() => setOpen(true)}>
        <strong>{t("babel.tabs.cards", { n: rows.length })}</strong>
        <span className="babel-best__cards">
          {best.map((r) => (
            <span key={r.id} className="babel-best__card" aria-label={`${t(`babel.cards.${r.id}.name`)} ${signed(r.gain.points)}`}>
              <BabelMini cardId={r.id} />
              <b>{signed(r.gain.points)}</b>
            </span>
          ))}
        </span>
        <Chevron width={3} className="babel-best__go" />
      </button>
      <BabelCardsModal open={open} run={run} onClose={() => setOpen(false)} />
    </>
  );
}
