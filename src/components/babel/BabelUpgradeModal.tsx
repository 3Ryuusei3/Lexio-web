import { useEffect, useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";

import BabelCard from "../../atoms/BabelCard";
import { useUpgradeText } from "./BabelUpgradePick";
import { sfxAt } from "../../utils/sfx";
import BabelStage from "./BabelStage";

interface Props {
  /** Card being improved; null: closed */
  cardId: string | null;
  /** Changes for every new opening (the same card twice still replays) */
  resultKey?: number;
  onClose: () => void;
}

/** Each blow of the hammer, and when the card has turned over (the same
 *  times as in babelMoments.scss) */
const BLOWS_MS = [500, 1000, 1500];
const DONE_MS = 1650;

/** The sparks of a blow: where each one goes, and how far */
const SPARKS = [
  [-172, 5.5], [-148, 7], [-120, 5], [-95, 6.5], [-68, 5], [-40, 6.5], [-12, 5], [22, 6], [70, 4.5], [118, 5], [155, 6],
];

/** Blacksmith: three blows of the hammer on the card, sparks flying, and it
 *  turns over, improved; under it, the change */
export default function BabelUpgradeModal({ cardId, resultKey, onClose }: Props) {
  const { t } = useTranslation();
  const [done, setDone] = useState(false);
  const text = useUpgradeText();
  useEffect(() => {
    if (!cardId) return;
    setDone(false);
    const id = setTimeout(() => setDone(true), DONE_MS);
    // (each blow of the hammer, then the card improved)
    const quiet = sfxAt(
      [BLOWS_MS[0], "hammer", { volume: 0.5 }],
      [BLOWS_MS[1], "hammer", { volume: 0.55, rate: 1.06 }],
      [BLOWS_MS[2], "hammer", { volume: 0.65, rate: 1.12 }],
      [DONE_MS, "card", { rate: 1.12 }],
    );
    return () => {
      clearTimeout(id);
      quiet();
    };
  }, [cardId, resultKey]);
  if (!cardId) return null;

  return (
    // (its key: Bendición's second card comes in a drawer of its own)
    <BabelStage
      key={`${cardId}:${resultKey}`}
      className="babel-upgrade"
      label={t("babel.shop.items.blacksmith.name")}
      title={t(done ? "babel.upgrade.done" : "babel.upgrade.working")}
      tone={done ? "green" : "gold"}
      onClose={done ? onClose : undefined}
    >
      <div className={`babel-upgrade__stage ${done ? "is-done" : ""}`}>
        {done && <div className="babel-chest__burst" aria-hidden="true" />}
        <div className="babel-upgrade__anvil">
          <div className="babel-upgrade__card">
            <BabelCard cardId={cardId} upgraded={done} variant="tall" />
            {done && <span className="babel-upgrade__flash" aria-hidden="true" />}
          </div>
        </div>
        {/* (they stay a moment after the last blow) */}
        <span className="babel-upgrade__sparks" aria-hidden="true">
          {SPARKS.map(([angle, far], i) => (
            <i key={i} style={{ "--a": `${angle}deg`, "--far": `${far}rem` } as CSSProperties} />
          ))}
        </span>
        {!done && (
          <span className="babel-upgrade__hammer" aria-hidden="true">
            <svg viewBox="0 0 60 120">
              <path className="is-handle" d="M25 34H35L37 114Q30 120 23 114Z" />
              <path className="is-head" d="M12 8H42L54 14V30L42 36H12Z" />
              <path className="is-face" d="M4 5H14V39H4Z" />
            </svg>
          </span>
        )}
      </div>
      <div className={`babel-upgrade__diff ${done ? "is-done" : ""}`}>
        <span className="babel-upgrade__before">{text(cardId).before}</span>
        <span className="babel-upgrade__arrow" aria-hidden="true">
          ▼
        </span>
        <span className="babel-upgrade__after">{text(cardId).after}</span>
      </div>
    </BabelStage>
  );
}
