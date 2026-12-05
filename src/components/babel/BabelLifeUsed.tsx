import { useTranslation } from "react-i18next";

import BabelTower from "../../atoms/BabelTower";
import StatBox from "../../atoms/StatBox";
import WordListDisplay from "../../atoms/WordListDisplay";
import { HeartIcon } from "../../atoms/BabelFloorBar";
import BabelPanelActions from "./BabelPanelActions";
import useBabelStore from "../../store/useBabelStore";
import useGameStore from "../../store/useGameStore";
import useMobileLayout from "../../hooks/useMobileLayout";
import useCaptainName from "../../modes/babel/useCaptainName";
import useBabelSound from "../../modes/babel/useBabelSound";
import { retryFloor } from "../../modes/babel/controller";
import { canSteer, sendBabelAction } from "../../modes/babel/room";
import { computeEffects } from "../../modes/babel/cards";
import endSound from "../../assets/sounds/end.mp3";
import BabelScroll from "../../atoms/BabelScroll";
import BabelTopPurse from "../../atoms/BabelTopPurse";
import { primeMobileKeyboard } from "../../utils/mobileKeyboard";
import FitText from "../../atoms/FitText";

/**
 * A floor failed with an extra life: how far it was (points, goal, what was
 * missing), the words that got away, then the same floor again.
 */
export default function BabelLifeUsed() {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const floor = useBabelStore((s) => s.floor);
  const lives = useBabelStore((s) => s.lives);
  const cards = useBabelStore((s) => s.cards);
  const multi = useBabelStore((s) => s.multi);
  const result = useBabelStore((s) => s.results[s.results.length - 1]);
  const lastLevelWords = useGameStore((s) => s.lastLevelWords);
  const captainName = useCaptainName();
  useBabelSound(endSound);
  const mine = !multi || canSteer();
  const missed = lastLevelWords.filter((w) => !w.guessed);
  const short = result?.goal ? Math.max(0, result.goal - result.points) : null;

  const action = mine ? (
    <button
      type="button"
      className="btn btn--babel"
      autoFocus
      onClick={() => {
        // This tap opens the keyboard for the floor (phones)
        primeMobileKeyboard();
        if (multi) sendBabelAction({ type: "continue" });
        else retryFloor();
      }}
    >
      ↻ {t("babel.life.retry", { floor })}
    </button>
  ) : (
    <button type="button" className="btn btn--babel" disabled>
      <FitText>{t("babel.room.waitingFor", { name: captainName ?? "" })}</FitText>
    </button>
  );

  return (
    <>
      <div className="game__container babel-screen babel-screen--v4 babel-screen--life">
        <BabelPanelActions />
        <BabelTopPurse />
        <h1 className="screen-ribbon screen-ribbon--pink">
          {t("babel.life.title")}
        </h1>
        <BabelScroll>
          <BabelTower
            floor={floor}
            lost
            noShop={computeEffects(cards).noShop}
            className="babel-box-tower"
          />
          <div className="babel-life">
            <span className="babel-life__heart" aria-hidden="true">
              <HeartIcon />
            </span>
            <div className="babel-life__copy">
              <p className="babel-life__text">
                {t("babel.life.text", { floor })}
              </p>
              <p className="babel-life__left">
                {t("babel.life.left", { count: lives })}
              </p>
            </div>
          </div>
          {result && (
            <div className="stat-grid babel-v4-stats babel-life__stats">
              <StatBox
                accent="yellow"
                label={t("babel.stats.points")}
                value={result.points}
                size="sm"
              />
              {result.goal ? (
                <StatBox
                  accent="cyan"
                  label={t("babel.life.goal")}
                  value={result.goal}
                  size="sm"
                />
              ) : null}
              {short !== null && (
                <StatBox
                  accent="red"
                  label={t("babel.life.short")}
                  value={t("babel.life.shortValue", { n: short })}
                  size="sm"
                />
              )}
              <StatBox
                accent="green"
                label={t("babel.lives")}
                value={lives}
                size="sm"
                icon={<HeartIcon />}
              />
            </div>
          )}
          {missed.length > 0 && (
            <div className="babel-v4-words babel-life__words">
              <WordListDisplay
                lastLevelWords={missed}
                columns={
                  isMobile
                    ? 3
                    : Math.min(5, Math.max(3, Math.ceil(missed.length / 3)))
                }
                title={t("babel.life.missed", { n: missed.length })}
              />
            </div>
          )}
          {!isMobile && <div className="babel-v4-actions">{action}</div>}
        </BabelScroll>
      </div>
      {isMobile && <div className="screen-actions">{action}</div>}
    </>
  );
}
