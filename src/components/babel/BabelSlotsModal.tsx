import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import { JACKPOT_MAX } from "../../modes/babel/controller";
import { sfx } from "../../utils/sfx";

interface Props {
  /** Coins it gave; null: closed */
  won: number | null;
  /** What it cost */
  paid: number;
  /** Changes for every new pull (the same result twice still spins) */
  resultKey?: number;
  onClose: () => void;
}

/** Symbols on the reels (the game's font) */
const SYMBOLS = ["$", "7", "★", "?", "♦"];
/** How long the reels spin, and the gap between each one stopping */
const SPIN_MS = 1100;
const STOP_GAP_MS = 450;

/** Where the reels land, by how much it gave: nothing → all different,
 *  a little → two coins, more → three coins, a lot → stars, all → 777 */
const slotReels = (won: number): [string, string, string] =>
  won <= 0
    ? ["?", "$", "7"]
    : won >= JACKPOT_MAX
      ? ["7", "7", "7"]
      : won >= 11
        ? ["★", "★", "★"]
        : won >= 6
          ? ["$", "$", "$"]
          : ["$", "$", "?"];

/** Tragaperras: three reels spin and stop, then what it gave and what it
 *  cost (won or lost overall) */
export default function BabelSlotsModal({ won, paid, resultKey, onClose }: Props) {
  const { t } = useTranslation();
  // Reels stopped so far (0–3)
  const [stopped, setStopped] = useState(0);
  useEffect(() => {
    if (won === null) return;
    setStopped(0);
    sfx("roulette");
    const ids = [0, 1, 2].map((i) =>
      setTimeout(
        () => {
          setStopped(i + 1);
          sfx(i === 2 ? (won > 0 ? "coin" : "miss") : "rouletteStop");
        },
        SPIN_MS + i * STOP_GAP_MS,
      ),
    );
    return () => ids.forEach(clearTimeout);
  }, [won, resultKey]);
  if (won === null) return null;

  const reels = slotReels(won);
  const done = stopped >= 3;
  const net = won - paid;
  return createPortal(
    <div className="modal open" onClick={done ? onClose : undefined} role="presentation">
      <div
        className="modal__content babel-slots"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t("babel.shop.items.jackpot.name")}
      >
        <p className="babel-slots__kicker">{t("babel.shop.items.jackpot.name")}</p>
        <div className="babel-slots__machine">
          {reels.map((symbol, i) => (
            <span
              key={i}
              className={`babel-slots__reel ${i < stopped ? "is-stopped" : ""}`}
              aria-hidden="true"
            >
              {i < stopped ? (
                <b>{symbol}</b>
              ) : (
                <span className="babel-slots__strip">
                  {[...SYMBOLS, ...SYMBOLS].map((s, j) => (
                    <b key={j}>{s}</b>
                  ))}
                </span>
              )}
            </span>
          ))}
        </div>
        <div className={`babel-slots__result ${done ? "is-shown" : ""}`} aria-live="polite">
          {done && (
            <>
              <h2 className="babel-slots__won">
                {won > 0 ? t("babel.slots.won", { n: won }) : t("babel.slots.none")}
              </h2>
              <p className={`babel-slots__net ${net >= 0 ? "is-up" : "is-down"}`}>
                {t("babel.slots.paid", { n: paid })} ·{" "}
                {net > 0
                  ? t("babel.slots.gain", { n: net })
                  : net < 0
                    ? t("babel.slots.loss", { n: -net })
                    : t("babel.slots.even")}
              </p>
            </>
          )}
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
