import { useTranslation } from "react-i18next";

import BabelTower from "../../atoms/BabelTower";
import BabelPanelActions from "./BabelPanelActions";
import { BabelCardsPanel, BabelNextPanel, BabelRunStats } from "./BabelPanels";
import useBabelStore from "../../store/useBabelStore";
import useMobileLayout from "../../hooks/useMobileLayout";
import useSettled from "../../modes/babel/useSettled";
import { startNextFloor } from "../../modes/babel/controller";
import { canSteer, sendBabelAction } from "../../modes/babel/room";
import useCaptainName from "../../modes/babel/useCaptainName";
import { computeEffects } from "../../modes/babel/cards";
import { BOSS_FLOOR } from "../../modes/babel/floors";
import BabelScroll from "../../atoms/BabelScroll";
import BabelTopPurse from "../../atoms/BabelTopPurse";
import BabelPlayersButton from "../../atoms/BabelPlayersButton";
import { BabelBackButton } from "../../atoms/BabelReview";
import { primeMobileKeyboard } from "../../utils/mobileKeyboard";

/**
 * The antesala: right before a floor (after the card, the shop or the
 * event). What the floor brings, what you carry and your cards, the new
 * ones marked; then the floor starts.
 */
export default function BabelNextFloor() {
  const { t } = useTranslation();
  const settled = useSettled();
  const isMobile = useMobileLayout();
  const floor = useBabelStore((s) => s.floor);
  const cards = useBabelStore((s) => s.cards);
  const multi = useBabelStore((s) => s.multi);
  const captainName = useCaptainName();
  const mine = !multi || canSteer();
  const effects = computeEffects(cards);
  const next = floor + 1;
  const isBoss = next >= BOSS_FLOOR;
  // New since the last floor: picked after it, or bought / won at this stop
  const newIds = cards.filter((c) => (c.since ?? -1) >= floor).map((c) => c.id);

  const action = mine ? (
    <button
      type="button"
      className="btn btn--babel babel-climb-btn"
      onClick={() => {
        if (!settled) return;
        // This tap opens the keyboard for the floor (phones)
        primeMobileKeyboard();
        if (multi) sendBabelAction({ type: "continue" });
        else startNextFloor();
      }}
      autoFocus
    >
      {isBoss
        ? `★ ${t("babel.ante.startBoss")}`
        : `▲ ${t("babel.ante.start", { floor: next })}`}
    </button>
  ) : (
    <button type="button" className="btn btn--babel" disabled>
      {t("babel.room.waitingFor", { name: captainName ?? "" })}
    </button>
  );

  return (
    <>
      <div className="game__container babel-screen babel-screen--v4 babel-screen--next">
        <BabelPanelActions />
        <BabelTopPurse />
        <h1
          className={`screen-ribbon ${isBoss ? "screen-ribbon--boss" : "screen-ribbon--babel"}`}
        >
          {isBoss
            ? t("babel.ante.boss")
            : t("babel.ante.title", { floor: next })}
        </h1>
        <BabelScroll>
          <BabelTower
            floor={floor}
            passed
            noShop={effects.noShop}
            className="babel-box-tower"
          />
          <BabelRunStats />
          <div className="babel-v4-panels babel-ante-panels">
            <BabelNextPanel floor={next} />
            <BabelCardsPanel newCardIds={newIds} />
          </div>
          {!isMobile && (
            <div className="babel-v4-actions">
              <BabelBackButton />
              {multi && <BabelPlayersButton />}
              {action}
            </div>
          )}
        </BabelScroll>
      </div>
      {isMobile && (
        <div className="screen-actions">
          <BabelBackButton />
          {multi && <BabelPlayersButton />}
          {action}
        </div>
      )}
    </>
  );
}
