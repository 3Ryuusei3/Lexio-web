import { useTranslation } from "react-i18next";

import { formatMultiplier } from "../../atoms/BabelCard";
import { Coin } from "../../atoms/BabelFloorBar";
import MultiplierList from "../../atoms/MultiplierList";
import PointsWindow from "../../atoms/PointsWindow";
import ReasonSign from "../../atoms/ReasonSign";
import type { MultiplierPart } from "../../modes/babel/economy";
import { ON_THE_FLOOR, formatPoints, type FloorGroup } from "../../modes/babel/useFloorSum";

/** Where a floor's points and coins come from, line by line (the cards that
 *  act on its words too), and what its multiplier is made of */
export default function BabelFloorDetail({
  title,
  groups,
  mult,
  coinMult,
  coinsWon,
  multParts,
  onClose,
}: {
  title: string;
  groups: FloorGroup[];
  mult: number;
  coinMult: number;
  coinsWon: number;
  multParts: MultiplierPart[];
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const signed = (n: number) => (n < 0 ? "−" : "+") + formatPoints(Math.abs(n));
  return (
    <PointsWindow title={title} onClose={onClose}>
          <div className="babel-floor-detail__groups">
            {groups.map((g) => (
              <section key={g.key}>
                <h3>
                  {t(`babel.score.groups.${g.key}`)}
                  {!!g.points && <b>{signed(g.points)}</b>}
                </h3>
                <ul>
                  {g.parts.map((l) => (
                    <li key={l.key}>
                      {l.card && <ReasonSign id={l.card} other={ON_THE_FLOOR.has(l.card) ? "event" : "item"} />}
                      <span>
                        {l.label} {l.detail && <small>{l.detail}</small>}
                      </span>
                      {!!l.points && <b className={l.points < 0 ? "is-minus" : ""}>{signed(l.points)}</b>}
                      {!!l.coins && (
                        <b className="babel-score__coins">
                          <Coin />
                          {l.coins}
                        </b>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <section>
            <h3>
              {t("babel.score.multipliers")} <b>×{formatMultiplier(mult)}</b>
            </h3>
            <MultiplierList parts={multParts} />
            {coinMult !== 1 && (
              <p className="babel-floor-detail__coins">
                {t("babel.score.tabCoins")} ×{formatMultiplier(coinMult)} = {coinsWon}
              </p>
            )}
          </section>
    </PointsWindow>
  );
}
