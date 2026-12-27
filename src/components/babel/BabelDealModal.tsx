import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import BabelCard from "../../atoms/BabelCard";
import BabelGlyph from "../../atoms/BabelGlyph";
import useMobileLayout from "../../hooks/useMobileLayout";
import { CARDS } from "../../modes/babel/cards";
import { sfx } from "../../utils/sfx";

interface Props {
  /** What the deal gave: an epic advantage and its pact; null: closed */
  deal: { advantage: string; pact: string } | null;
  /** Changes for every new deal */
  resultKey?: number;
  onClose: () => void;
}

/** When each card turns over */
const FIRST_MS = 1300;
const SECOND_MS = 2700;
/** How often the signs change on a card still face down */
const SPIN_MS = 90;
/** How long it stays if nobody closes it (rooms wait for it) */
const AUTO_CLOSE_MS = 12000;

const signsOf = (kind: "advantage" | "pact") =>
  CARDS.filter(
    (c) => c.kind === kind && !c.eventOnly && (kind === "pact" || c.rarity === "epic"),
  ).map((c) => c.id);

/** Trato del diablo: two cards face down with their signs spinning; the
 *  advantage turns over first, then the pact that comes with it */
export default function BabelDealModal({ deal, resultKey, onClose }: Props) {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  /** Cards turned over: 0, 1 or both */
  const [turned, setTurned] = useState(0);
  const [spin, setSpin] = useState(0);
  const isOpen = deal !== null;

  useEffect(() => {
    if (!isOpen) return;
    setTurned(0);
    const ids = [
      setTimeout(() => setTurned((n) => Math.max(n, 1)), FIRST_MS),
      setTimeout(() => setTurned(2), SECOND_MS),
      setTimeout(onClose, AUTO_CLOSE_MS),
    ];
    return () => ids.forEach(clearTimeout);
    // (a new deal starts over)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, resultKey]);
  useEffect(() => {
    if (!isOpen || turned >= 2) return;
    const id = setInterval(() => {
      setSpin((n) => n + 1);
      sfx("roulette", { volume: 0.25, rate: turned ? 0.8 : 1 });
    }, SPIN_MS);
    return () => clearInterval(id);
  }, [isOpen, turned]);
  useEffect(() => {
    if (isOpen && turned > 0) sfx(turned === 1 ? "card" : "minion");
  }, [isOpen, turned]);
  if (!deal) return null;

  const done = turned >= 2;
  const side = (kind: "advantage" | "pact", at: number) => {
    const signs = signsOf(kind);
    const up = turned >= at;
    return (
      <div className={`babel-deal__side babel-deal__side--${kind} ${up ? "is-up" : ""}`}>
        <p className="babel-deal__label">{t(`babel.deal.${kind}`)}</p>
        <div className="babel-deal__slot">
          {up ? (
            <BabelCard cardId={deal[kind]} variant={isMobile ? "wide" : "tall"} />
          ) : (
            <span className="babel-deal__back" aria-hidden="true">
              <span>
                <BabelGlyph id={signs[(spin * 7) % signs.length]} />
              </span>
            </span>
          )}
        </div>
      </div>
    );
  };

  return createPortal(
    // (a tap before the end turns both over; then, it closes)
    <div className="modal open" onClick={done ? onClose : () => setTurned(2)} role="presentation">
      <div
        className="modal__content babel-deal"
        role="dialog"
        aria-modal="true"
        aria-label={t("babel.event.devilDeal.name")}
        onClick={(e) => {
          e.stopPropagation();
          if (!done) setTurned(2);
        }}
      >
        <h2 className="babel-picked__kicker babel-picked__kicker--pact">{t("babel.event.devilDeal.name")}</h2>
        <div className="babel-deal__cards">
          {side("advantage", 1)}
          {side("pact", 2)}
        </div>
        <button
          type="button"
          className="btn btn--babel"
          autoFocus
          onClick={(e) => {
            e.stopPropagation();
            if (done) onClose();
            else setTurned(2);
          }}
        >
          {t(done ? "babel.deal.close" : "babel.score.skip")}
        </button>
      </div>
    </div>,
    document.body,
  );
}
