import { useEffect, useState } from "react";
import useFollowReveal from "../../hooks/useFollowReveal";
import { useTranslation } from "react-i18next";

import PointsSheet from "../../atoms/PointsSheet";
import PointsWords from "../../atoms/PointsWords";
import useGameStore from "../../store/useGameStore";
import useLastWordsWithNames from "../../hooks/useLastWordsWithNames";
import BabelScroll from "../../atoms/BabelScroll";
import BabelTopPurse from "../../atoms/BabelTopPurse";
import { BabelBonusGot } from "./BabelPanels";
import { formatMultiplier } from "../../atoms/BabelCard";
import { BabelSideTower } from "../../atoms/BabelTower";
import BabelPanelActions from "./BabelPanelActions";
import useBabelStore from "../../store/useBabelStore";
import useMobileLayout from "../../hooks/useMobileLayout";
import useSettled from "../../modes/babel/useSettled";
import useCaptainName from "../../modes/babel/useCaptainName";
import { continueAfterScore } from "../../modes/babel/controller";
import { canSteer, sendBabelAction } from "../../modes/babel/room";
import useKeepFloorWords from "../../modes/babel/floorWords";
import useFloorSum, { formatPoints } from "../../modes/babel/useFloorSum";
import { BabelReviewActions } from "../../atoms/BabelReview";
import { useWordsLine } from "../../hooks/useWordsLine";
import BabelRunButtons from "../../atoms/BabelRunButtons";
import FitText from "../../atoms/FitText";
import { useClimbing } from "../../modes/babel/climbing";
import { sfx } from "../../utils/sfx";
import usePointsReveal from "../../hooks/usePointsReveal";
import useTallySound from "../../hooks/useTallySound";
import BabelFloorDetail from "./BabelFloorDetail";

export default function BabelFloorScore({ review = false }: { review?: boolean }) {
  const { t } = useTranslation();
  const settled = useSettled();
  const isMobile = useMobileLayout();
  const floor = useBabelStore((s) => s.floor);
  const cards = useBabelStore((s) => s.cards);
  const results = useBabelStore((s) => s.results);
  const coins = useBabelStore((s) => s.coins);
  const multi = useBabelStore((s) => s.multi);
  const captainName = useCaptainName();
  const mine = !multi || canSteer();
  const result = results[results.length - 1];

  const words = useLastWordsWithNames(useGameStore((s) => s.lastLevelWords), multi);
  const scores = useBabelStore((s) => s.wordScores);
  const myName = useGameStore((s) => s.playerName);

  const { groups, multParts, mult, coinMult, coinsWon, runBefore, runNow, pointsOf, extras, subtotal } = useFloorSum(
    result,
    results,
    cards,
  );
  // (its summary, from the tower, any time later)
  useKeepFloorWords(results.length - 1, words, scores, cards);
  const { line: wordsLine, view, setView } = useWordsLine(pointsOf("words"), scores);
  const items = [wordsLine, ...extras];

  // (the tower is still over it, winning the floor: it all waits)
  const climbing = useClimbing((c) => c.on) && !review;
  const { wordsIn, sheetIn, scoreIn, sounds, done, skipped, skip } = usePointsReveal({ instant: review, wait: climbing });
  // (the screen follows them down as they come)
  useFollowReveal(sounds, ".points-sheet__panel, .points-sheet__score");
  // A tick with the sum and the total with the score (once per floor;
  // looked at again, quiet)
  useTallySound(review || !result ? null : result, sounds, 2, skipped);
  // Where it all comes from, line by line (tapped, once all is counted)
  const [detail, setDetail] = useState(false);

  // The coins fly to the purse once the sum is there
  const coinsIn = scoreIn;
  const [purseCoins, setPurseCoins] = useState(coins - coinsWon);
  useEffect(() => {
    if (!coinsIn) return;
    if (skipped || coinsWon <= 0) {
      setPurseCoins(coins);
      return;
    }
    const from = document.querySelector('.babel-screen--score [data-key="coins"] b');
    const purse = document.querySelector(".babel-screen--score .babel-purse__coins");
    flyCoins(from, purse, Math.min(coinsWon, 8), () => {
      setPurseCoins(coins);
      if (!review) sfx("coin");
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coinsIn]);

  const action = review ? (
    <BabelReviewActions view="score" />
  ) : mine ? (
    // (until all is there, it only shows it)
    <button
      type="button"
      className="btn btn--babel babel-climb-btn"
      onClick={done ? () => settled && (multi ? sendBabelAction({ type: "continue" }) : continueAfterScore()) : skip}
      autoFocus
    >
      {result?.bonus ? t("babel.ante.startShort", { floor: floor + 1 }) : t("babel.ante.toChoice")}
    </button>
  ) : (
    <button type="button" className="btn btn--babel" disabled>
      <FitText>{t("babel.room.waitingFor", { name: captainName ?? "" })}</FitText>
    </button>
  );

  return (
    <>
      <div
        className="game__container babel-screen babel-screen--v4 babel-screen--floor babel-screen--score"
        onClick={done ? undefined : skip}
      >
        <BabelPanelActions />
        <BabelTopPurse coins={review ? undefined : purseCoins} />
        <h1 className="screen-ribbon screen-ribbon--green">
          {result?.bonus
            ? t("babel.bonusFloorDone")
            : result?.perfect
              ? t("babel.choice.perfect", { floor })
              : t("babel.choice.title", { floor })}
        </h1>
        <BabelScroll>
          <BabelSideTower floor={floor} passed />
          {/* An elite floor's bonus (the rare card comes next) */}
          {result?.eliteBonus && (
            <BabelBonusGot
              id={result.eliteBonus}
              power={cards.find((c) => c.id === result.eliteBonus)?.power ?? 1}
            />
          )}
          <div className="points-layout">
            <PointsWords
              why
              words={words}
              scores={scores}
              playerName={multi ? myName : undefined}
              counting={!skipped}
              shown={wordsIn}
              settled={done}
              view={view}
              onView={setView}
            />
            <PointsSheet
              title={t("wordPoints.sheet.floorTitle", { floor })}
              items={items}
              multiplier={{
                label: t("babel.score.multipliers"),
                detail: t("wordPoints.sheet.over", { n: formatPoints(subtotal) }),
                value: `×${formatMultiplier(mult)}`,
                onOpen: () => setDetail(true),
              }}
              totalLabel={t("wordPoints.sheet.floorTotal")}
              total={Math.round(subtotal * mult)}
              scoreLabel={t(multi ? "wordPoints.scoreRoom" : "wordPoints.score")}
              scoreBefore={runBefore}
              score={runNow}
              open={sheetIn}
              scoreOpen={scoreIn}
              settled={done}
              instant={skipped}
            />
          </div>
          {!isMobile && <div className="babel-v4-actions">{action}</div>}
        </BabelScroll>
      </div>
      {isMobile && (
        <div className="screen-actions">
          {action}
          {!review && <BabelRunButtons />}
        </div>
      )}
      {detail && (
        <BabelFloorDetail
          title={t("babel.score.floorTotal", { floor })}
          groups={groups}
          mult={mult}
          coinMult={coinMult}
          coinsWon={coinsWon}
          multParts={multParts}
          onClose={() => setDetail(false)}
        />
      )}
    </>
  );
}

/** A few coins fly from one place to another; `done` when the last lands */
function flyCoins(from: Element | null, to: Element | null, n: number, done: () => void) {
  if (!from || !to || n <= 0) {
    done();
    return;
  }
  const a = from.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  const x0 = a.left + a.width / 2;
  const y0 = a.top + a.height / 2;
  const x1 = b.left + b.width / 2;
  const y1 = b.top + b.height / 2;
  let left = n;
  for (let i = 0; i < n; i++) {
    const coin = document.createElement("span");
    coin.className = "babel-fx__coin";
    coin.style.left = `${x0}px`;
    coin.style.top = `${y0}px`;
    document.body.appendChild(coin);
    const anim = coin.animate(
      [
        { transform: "translate(-50%, -50%) scale(0.6)", opacity: 0 },
        {
          transform: `translate(calc(-50% + ${(i % 3) * 10 - 10}px), calc(-50% - 1.5rem)) scale(1.1)`,
          opacity: 1,
          offset: 0.3,
        },
        {
          transform: `translate(calc(-50% + ${x1 - x0}px), calc(-50% + ${y1 - y0}px)) scale(0.8)`,
          opacity: 1,
        },
      ],
      { duration: 900, delay: i * 100, easing: "cubic-bezier(0.45, 0, 0.7, 1)", fill: "both" },
    );
    anim.onfinish = () => {
      coin.remove();
      to.animate?.([{ scale: "1" }, { scale: "1.12" }, { scale: "1" }], { duration: 240 });
      left -= 1;
      if (left === 0) done();
    };
  }
}
