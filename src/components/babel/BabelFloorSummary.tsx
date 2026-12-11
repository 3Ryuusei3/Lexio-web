import { useState } from "react";
import { useTranslation } from "react-i18next";

import SegmentedTabs from "../../atoms/SegmentedTabs";
import WordListDisplay from "../../atoms/WordListDisplay";
import BabelTower from "../../atoms/BabelTower";
import BabelOwnedCards from "./BabelOwnedCards";
import BabelPanelActions from "./BabelPanelActions";
import { BabelCardsPanel, BabelNextPanel, BabelRunStats } from "./BabelPanels";
import useBabelStore from "../../store/useBabelStore";
import useGameStore from "../../store/useGameStore";
import useMobileLayout from "../../hooks/useMobileLayout";
import useSettled from "../../modes/babel/useSettled";
import { continueAfterSummary } from "../../modes/babel/controller";
import { canSteer, sendBabelAction } from "../../modes/babel/room";
import useCaptainName from "../../modes/babel/useCaptainName";
import { computeEffects } from "../../modes/babel/cards";
import {
  EVENT_AFTER_FLOORS,
  shopAfter,
} from "../../modes/babel/floors";
import BabelScroll from "../../atoms/BabelScroll";
import BabelTopPurse from "../../atoms/BabelTopPurse";
import BabelPlayersButton from "../../atoms/BabelPlayersButton";
import { BabelReviewActions, BabelNavArrows } from "../../atoms/BabelReview";
import FitText from "../../atoms/FitText";

/**
 * Right after a floor (the card comes next): like the infinite's lobby. The
 * floor jump, the tower, the floor's numbers in a row, then panels (last
 * words · next floor · your cards) and the button at the bottom.
 */
export default function BabelFloorSummary({
  review = false,
}: {
  review?: boolean;
}) {
  const { t } = useTranslation();
  const settled = useSettled();
  const isMobile = useMobileLayout();
  const floor = useBabelStore((s) => s.floor);
  const allCards = useBabelStore((s) => s.cards);
  const result = useBabelStore((s) => s.results[s.results.length - 1]);
  const multi = useBabelStore((s) => s.multi);
  // After the event's extra floor no card: on to the next floor
  const bonus = useBabelStore((s) => s.bonusFloor);
  const { lastLevelWords } = useGameStore();
  const captainName = useCaptainName();
  // Room: the captain (or the host) moves everyone on
  const mine = !multi || canSteer();
  // Phones: summary / your cards (desktop shows the cards in a panel)
  const [tab, setTab] = useState<"summary" | "owned">("summary");
  const effects = computeEffects(allCards);

  const action = review ? (
    <BabelReviewActions view="summary" />
  ) : mine ? (
    <button
      type="button"
      className="btn btn--babel babel-climb-btn"
      onClick={() =>
        settled &&
        (multi ? sendBabelAction({ type: "continue" }) : continueAfterSummary())
      }
      autoFocus
    >
      {bonus ? t("babel.ante.startShort", { floor: floor + 1 }) : t("babel.ante.toChoice")} ›
    </button>
  ) : (
    <button type="button" className="btn btn--babel" disabled>
      <FitText>{t("babel.room.waitingFor", { name: captainName ?? "" })}</FitText>
    </button>
  );

  return (
    <>
      <div className="game__container babel-screen babel-screen--v4 babel-screen--floor">
        <BabelPanelActions />
        <BabelTopPurse />
        <h1 className="screen-ribbon screen-ribbon--green">
          {result?.perfect
            ? t("babel.choice.perfect", { floor })
            : t("babel.choice.title", { floor })}
        </h1>
        <BabelScroll>
          <BabelTower
            floor={floor}
            passed
            noShop={effects.noShop}
            className="babel-box-tower"
          />
          {isMobile && (
            <SegmentedTabs
              tabs={[
                { key: "summary", label: t("babel.tabs.summary") },
                {
                  key: "owned",
                  label: t("babel.tabs.owned", { n: allCards.length }),
                },
              ]}
              active={tab}
              onChange={setTab}
            />
          )}

          {isMobile && tab === "owned" ? (
            <BabelOwnedCards split />
          ) : (
            <>
              <BabelRunStats />
              <div className="babel-v4-panels babel-v4-panels--floor">
                <div className="babel-v4-words">
                  <WordListDisplay
                    lastLevelWords={lastLevelWords}
                    columns={3}
                  />
                </div>
                <BabelNextPanel
                  floor={floor + 1}
                  stopFirst={
                    shopAfter(floor, effects)
                      ? "shop"
                      : EVENT_AFTER_FLOORS.includes(floor)
                        ? "event"
                        : null
                  }
                />
                {!isMobile && <BabelCardsPanel />}
              </div>
            </>
          )}
          {!isMobile && (
            <div className="babel-v4-actions">
              {review ? (
                action
              ) : (
                <BabelNavArrows>
                  {multi && <BabelPlayersButton />}
                  {action}
                </BabelNavArrows>
              )}
            </div>
          )}
        </BabelScroll>
      </div>
      {/* Phones: stuck to the bottom of the screen, like the lobby */}
      {isMobile && (
        <div className="screen-actions">
          {review ? (
            action
          ) : (
            <BabelNavArrows>
              {multi && <BabelPlayersButton />}
              {action}
            </BabelNavArrows>
          )}
        </div>
      )}
    </>
  );
}
