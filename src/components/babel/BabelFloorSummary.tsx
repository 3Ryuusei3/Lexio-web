import { useState } from "react";
import { useTranslation } from "react-i18next";

import SegmentedTabs from "../../atoms/SegmentedTabs";
import StatBox from "../../atoms/StatBox";
import WordListDisplay from "../../atoms/WordListDisplay";
import DifficultyTag from "../../atoms/DifficultyTag";
import BabelTower from "../../atoms/BabelTower";
import { formatMultiplier } from "../../atoms/BabelCard";
import { Coin, HeartIcon } from "../../atoms/BabelFloorBar";
import BabelOwnedCards from "./BabelOwnedCards";
import BabelPanelActions from "./BabelPanelActions";
import { BabelCardsPanel, BabelNextPanel } from "./BabelPanels";
import useBabelStore from "../../store/useBabelStore";
import useGameStore from "../../store/useGameStore";
import useMobileLayout from "../../hooks/useMobileLayout";
import { continueAfterSummary } from "../../modes/babel/controller";
import { canSteer, sendBabelAction } from "../../modes/babel/room";
import useCaptainName from "../../modes/babel/useCaptainName";
import { computeEffects } from "../../modes/babel/cards";
import { floorTimeBonus } from "../../modes/babel/economy";
import { EVENT_AFTER_FLOORS, SHOP_AFTER_FLOORS } from "../../modes/babel/floors";

/**
 * After picking the card: like the infinite's lobby. The tower, the floor's
 * numbers in a row, then panels (last words · next floor · your cards) and
 * the button at the bottom.
 */
export default function BabelFloorSummary() {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const floor = useBabelStore((s) => s.floor);
  const cards = useBabelStore((s) => s.cards);
  const coins = useBabelStore((s) => s.coins);
  const lives = useBabelStore((s) => s.lives);
  const picked = useBabelStore((s) => s.picked);
  const result = useBabelStore((s) => s.results[s.results.length - 1]);
  const totalPoints = useBabelStore((s) => s.totalPoints);
  const multi = useBabelStore((s) => s.multi);
  const { lastLevelWords, gameDifficulty } = useGameStore();
  const captainName = useCaptainName();
  // Room: the captain (or the host) moves everyone on
  const mine = !multi || canSteer();
  // Phones: summary / your cards (desktop shows the cards in a panel)
  const [tab, setTab] = useState<"summary" | "owned">("summary");
  const effects = computeEffects(cards);
  const shopNext = SHOP_AFTER_FLOORS.includes(floor) && !effects.noShop;
  const eventNext = EVENT_AFTER_FLOORS.includes(floor);
  const next = floor + 1;
  const timeBonus = result ? floorTimeBonus(result) : 0;

  const action = mine ? (
    <button
      type="button"
      className="btn btn--babel babel-climb-btn"
      onClick={() =>
        multi ? sendBabelAction({ type: "continue" }) : continueAfterSummary()
      }
      autoFocus
    >
      {shopNext
        ? t("babel.choice.toShop")
        : eventNext
          ? t("babel.choice.toEvent")
          : `▲ ${t("babel.climb", { floor: next })}`}
    </button>
  ) : (
    <button type="button" className="btn btn--babel" disabled>
      {t("babel.room.waitingFor", { name: captainName ?? "" })}
    </button>
  );

  const stats = result && (
    <div className="stat-grid babel-v4-stats">
      <StatBox
        accent="yellow"
        label={t("babel.stats.points")}
        value={result.points + timeBonus}
        note={
          timeBonus > 0
            ? t("babel.stats.pointsNote", { letters: result.points, time: timeBonus })
            : undefined
        }
        size="sm"
      />
      <StatBox accent="cyan" label={t("babel.stats.total")} value={totalPoints} size="sm" />
      <StatBox
        accent="white"
        label={t("babel.stats.time_short")}
        value={`${result.timeLeft}${t("common.seconds")}`}
        size="sm"
      />
      <StatBox
        accent="orange"
        label={t("babel.coins")}
        value={coins}
        size="sm"
        icon={<Coin />}
      />
      <StatBox
        accent="green"
        label={t("babel.lives")}
        value={lives}
        size="sm"
        icon={<HeartIcon />}
      />
      <StatBox
        accent="pink"
        label={t("babel.stats.pacts")}
        value={`×${formatMultiplier(effects.scoreMultiplier)}`}
        size="sm"
      />
    </div>
  );

  return (
    <>
      <div className="game__container babel-screen babel-screen--v4 babel-screen--floor">
        <BabelPanelActions />
        {!isMobile && (
          <div className="difficulty-tag">
            <DifficultyTag gameDifficulty={gameDifficulty} />
          </div>
        )}
        <h1 className="screen-ribbon screen-ribbon--green">
          {result?.perfect
            ? t("babel.choice.perfect", { floor })
            : t("babel.choice.title", { floor })}
        </h1>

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
              { key: "owned", label: t("babel.tabs.owned", { n: cards.length }) },
            ]}
            active={tab}
            onChange={setTab}
          />
        )}

        {isMobile && tab === "owned" ? (
          <BabelOwnedCards split newCardId={picked} />
        ) : (
          <>
            {stats}
            <div className="babel-v4-panels babel-v4-panels--floor">
              <div className="babel-v4-words">
                <WordListDisplay lastLevelWords={lastLevelWords} columns={3} />
              </div>
              <BabelNextPanel floor={next} />
              {!isMobile && <BabelCardsPanel newCardId={picked} />}
            </div>
          </>
        )}
        {!isMobile && <div className="babel-v4-actions">{action}</div>}
      </div>
      {/* Phones: stuck to the bottom of the screen, like the lobby */}
      {isMobile && <div className="screen-actions">{action}</div>}
    </>
  );
}
