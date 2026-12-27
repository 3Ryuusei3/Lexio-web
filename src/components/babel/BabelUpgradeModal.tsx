import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import BabelCard from "../../atoms/BabelCard";
import { useUpgradeText } from "./BabelUpgradePick";
import { sfxAt } from "../../utils/sfx";

interface Props {
  /** Card being improved; null: closed */
  cardId: string | null;
  /** Changes for every new opening (the same card twice still replays) */
  resultKey?: number;
  onClose: () => void;
}

/** Blacksmith: the hammer hits the card, then the improved card and the change */
export default function BabelUpgradeModal({ cardId, resultKey, onClose }: Props) {
  const { t } = useTranslation();
  const [done, setDone] = useState(false);
  const text = useUpgradeText();
  useEffect(() => {
    if (!cardId) return;
    setDone(false);
    const id = setTimeout(() => setDone(true), 1500);
    // (each blow of the hammer, then the card improved)
    const quiet = sfxAt(
      [350, "hammer", { volume: 0.5 }],
      [850, "hammer", { volume: 0.55, rate: 1.06 }],
      [1350, "hammer", { volume: 0.6, rate: 1.12 }],
      [1500, "card", { rate: 1.12 }],
    );
    return () => {
      clearTimeout(id);
      quiet();
    };
  }, [cardId, resultKey]);
  if (!cardId) return null;

  return createPortal(
    <div className="modal open" onClick={done ? onClose : undefined} role="presentation">
      <div
        className="modal__content babel-chest babel-upgrade"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t("babel.shop.items.blacksmith.name")}
      >
        <h2 className="babel-chest__title">
          {done
            ? t("babel.upgrade.done", { card: t(`babel.cards.${cardId}.name`) })
            : t("babel.upgrade.working")}
        </h2>
        <div className={`babel-upgrade__stage ${done ? "is-done" : ""}`}>
          {done && <div className="babel-chest__burst" aria-hidden="true" />}
          {!done && (
            <span className="babel-upgrade__hammer" aria-hidden="true">
              <svg viewBox="0 0 48 48">
                <path d="M20 6h16l4 6-4 6H20z" />
                <path d="M26 18h6v26h-6z" />
              </svg>
            </span>
          )}
          <div className="babel-upgrade__card">
            <BabelCard cardId={cardId} upgraded={done} />
          </div>
        </div>
        <div className={`babel-upgrade__diff ${done ? "is-done" : ""}`}>
          <span className="babel-upgrade__before">{text(cardId).before}</span>
          <span className="babel-upgrade__arrow" aria-hidden="true">
            ▼
          </span>
          <span className="babel-upgrade__after">{text(cardId).after}</span>
        </div>
        {done && (
          <button type="button" className="btn btn--babel" autoFocus onClick={onClose}>
            {t("common.close")}
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}
