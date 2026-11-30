import { useTranslation } from "react-i18next";

import { Coin, HeartIcon } from "./BabelFloorBar";

/** What you carry between floors: lives and coins, in one capsule */
export default function BabelPurse({
  lives,
  coins,
}: {
  lives: number;
  coins: number;
}) {
  const { t } = useTranslation();
  return (
    <div className="babel-purse">
      <span className="babel-purse__lives" title={t("babel.lives")}>
        <HeartIcon /> {lives}
      </span>
      <span
        className="babel-purse__coins"
        aria-label={`${coins} ${t("babel.coins")}`}
      >
        <Coin /> {coins}
      </span>
    </div>
  );
}
