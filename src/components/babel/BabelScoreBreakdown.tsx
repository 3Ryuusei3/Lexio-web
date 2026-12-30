import { useTranslation } from "react-i18next";

import BabelPanel from "../../atoms/BabelPanel";
import { babelScoreRows } from "../../domain/scoreRows";
import { formatMultiplier } from "../../atoms/BabelCard";
import MultiplierList from "../../atoms/MultiplierList";
import {
  CARD_BY_ID,
  listedCards,
  type OwnedCard,
} from "../../modes/babel/cards";
import {
  legacyScore,
  multiplierParts,
  type FloorResult,
  type ScoreBreakdown,
} from "../../modes/babel/economy";

/**
 * Where a BABEL run's score comes from: each part (letters, climb, coins,
 * time, perfect floors, boss…), the subtotal, the multipliers and the total.
 * The end of a run and its page in the history (HISTORIAL) show the same.
 */
export default function BabelScoreBreakdown({
  score,
  results,
  cards: allCards,
  coins,
  className = "babel-summary__box",
  full = false,
}: {
  score: ScoreBreakdown;
  results: FloorResult[];
  cards: OwnedCard[];
  /** Coins left at the end (null: unknown, only their points show) */
  coins: number | null;
  className?: string;
  /** In its own window: plain lines, and the multipliers with their names */
  full?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const num = (n: number) =>
    new Intl.NumberFormat(i18n.language, {
      useGrouping: "always",
    } as unknown as Intl.NumberFormatOptions).format(n);
  const hasPacts = listedCards(allCards).some((c) => CARD_BY_ID[c.id]?.kind === "pact");
  const notes = [
    // (each floor with the pacts it was played with)
    ...(hasPacts && !legacyScore(results) ? [t("babel.summary.pactsPerFloor")] : []),
    ...(score.noErrors ? [t("babel.summary.noErrors")] : []),
  ];
  const rows = babelScoreRows({ score, results, cards: allCards, coins }, t);

  const parts = multiplierParts(allCards, results);
  if (full)
    return (
      <>
        <div className="babel-floor-detail__groups is-single">
          <section>
            <h3>
              {t("babel.summary.subtotal")} <b>{num(score.subtotal)}</b>
            </h3>
            <ul>
              {rows.map((r) => (
                <li key={r.label}>
                  <span>
                    {r.label} {r.detail && <small>{r.detail}</small>}
                  </span>
                  <b className={r.value < 0 ? "is-minus" : ""}>{r.value > 0 ? `+${num(r.value)}` : num(r.value)}</b>
                </li>
              ))}
            </ul>
          </section>
        </div>
        <section>
          <h3>
            {t("babel.score.multipliers")} <b>×{formatMultiplier(score.multiplier)}</b>
          </h3>
          {notes.length > 0 && <p className="babel-floor-detail__note">{notes.join(" · ")}</p>}
          <MultiplierList parts={parts} />
        </section>
      </>
    );

  return (
    <BabelPanel label={t("babel.summary.scoreTitle")} className={className}>
      <ul className="babel-summary__rows">
        {rows.map((r) => (
          <li key={r.label} className="babel-row">
            <span>
              {r.label} {r.detail && <small>{r.detail}</small>}
            </span>
            <b>{r.value > 0 ? `+${num(r.value)}` : num(r.value)}</b>
          </li>
        ))}
        <li className="babel-row babel-row--sub">
          <span>{t("babel.summary.subtotal")}</span>
          <b>{num(score.subtotal)}</b>
        </li>
        {score.multiplier !== 1 && (
          <li className="babel-row babel-row--mult">
            <span>{t("babel.summary.multiplier")}</span>
            <b>×{formatMultiplier(score.multiplier)}</b>
            {/* (what it was made of at the end) */}
            <MultiplierList
              parts={parts.filter((p) => p.id !== "base")}
              chips
            />
            {notes.length > 0 && <small>{notes.join(" · ")}</small>}
          </li>
        )}
        <li className="babel-row babel-row--total">
          <span>{t("babel.summary.total")}</span>
          <b>{num(score.total)}</b>
        </li>
      </ul>
    </BabelPanel>
  );
}
