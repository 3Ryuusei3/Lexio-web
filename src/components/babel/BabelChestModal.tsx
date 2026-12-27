import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import BabelCard from "../../atoms/BabelCard";
import { sfxAt } from "../../utils/sfx";

interface Props {
  /** Card the chest had (null: empty); undefined: closed */
  result: string | null | undefined;
  /** Changes for every new opening (the same card twice still replays) */
  resultKey?: number;
  onClose: () => void;
}

/** Mysterious chest: it shakes, opens, and shows what it had */
export default function BabelChestModal({ result, resultKey, onClose }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (result === undefined) return;
    setOpen(false);
    const id = setTimeout(() => setOpen(true), 1400);
    const quiet = sfxAt([0, "chest", { volume: 0.6 }], [1450, result ? "card" : "miss"]);
    return () => {
      clearTimeout(id);
      quiet();
    };
  }, [result, resultKey]);
  if (result === undefined) return null;

  return createPortal(
    <div className="modal open" onClick={open ? onClose : undefined} role="presentation">
      <div
        className="modal__content babel-chest"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t("babel.shop.items.chest.name")}
      >
        {!open ? (
          <>
            <span className="babel-chest__box" aria-hidden="true">
              ?
            </span>
            <p className="babel-chest__text">{t("babel.chest.opening")}</p>
          </>
        ) : result ? (
          <>
            <div className="babel-chest__burst" aria-hidden="true" />
            <h2 className="babel-chest__title">
              {t("babel.shop.chestWon", { card: t(`babel.cards.${result}.name`) })}
            </h2>
            <div className="babel-chest__card">
              <BabelCard cardId={result} />
            </div>
          </>
        ) : (
          <>
            <span className="babel-chest__box is-empty" aria-hidden="true">
              ∅
            </span>
            <h2 className="babel-chest__title">{t("babel.shop.chestEmpty")}</h2>
          </>
        )}
        {open && (
          <button type="button" className="btn btn--babel" autoFocus onClick={onClose}>
            {t("common.close")}
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}
