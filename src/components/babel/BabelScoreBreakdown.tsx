import { useTranslation } from "react-i18next";

import BabelPanel from "../../atoms/BabelPanel";
import { babelScoreRows } from "../../domain/scoreRows";
import { formatMultiplier } from "../../atoms/BabelCard";
import {
  CARD_BY_ID,
  cardMultiplier,
  computeEffects,
  listedCards,
  type OwnedCard,
} from "../../modes/babel/cards";
import {
  climbMultiplier,
  floorsPassed,
  legacyScore,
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
}: {
  score: ScoreBreakdown;
  results: FloorResult[];
  cards: OwnedCard[];
  /** Coins left at the end (null: unknown, only their points show) */
  coins: number | null;
  className?: string;
}) {
  const { t, i18n } = useTranslation();
  const num = (n: number) =>
    new Intl.NumberFormat(i18n.language, {
      useGrouping: "always",
    } as unknown as Intl.NumberFormatOptions).format(n);
  const cards = listedCards(allCards);
  const pacts = cards.filter((c) => CARD_BY_ID[c.id]?.kind === "pact");
  const climbed = floorsPassed(results);
  const rows = babelScoreRows({ score, results, cards: allCards, coins }, t);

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
            <span>
              {t("babel.summary.multiplier")}{" "}
              <small>
                {[
                  ...(climbed
                    ? [
                        t("babel.score.climbMult", {
                          n: climbed,
                          x: formatMultiplier(
                            climbMultiplier(results, computeEffects(cards)),
                          ),
                        }),
                      ]
                    : []),
                  ...pacts.map(
                    (p) =>
                      `${t(`babel.cards.${p.id}.name`)} ×${formatMultiplier(cardMultiplier(p))}`,
                  ),
                  // (each floor with the pacts it was played with)
                  ...(pacts.length && !legacyScore(results)
                    ? [t("babel.summary.pactsPerFloor")]
                    : []),
                  ...(score.noErrors ? [t("babel.summary.noErrors")] : []),
                ].join(" · ")}
              </small>
            </span>
            <b>×{formatMultiplier(score.multiplier)}</b>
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
