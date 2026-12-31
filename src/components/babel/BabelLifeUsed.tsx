import { useTranslation } from "react-i18next";

import { BabelSideTower } from "../../atoms/BabelTower";
import LifeUsed from "../../atoms/LifeUsed";
import RepeatIcon from "../../atoms/RepeatIcon";
import BabelPanelActions from "./BabelPanelActions";
import useBabelStore from "../../store/useBabelStore";
import useGameStore from "../../store/useGameStore";
import useLastWordsWithNames from "../../hooks/useLastWordsWithNames";
import useMobileLayout from "../../hooks/useMobileLayout";
import useCaptainName from "../../modes/babel/useCaptainName";
import useBabelSound from "../../modes/babel/useBabelSound";
import { retryFloor } from "../../modes/babel/controller";
import { goalPoints } from "../../modes/babel/economy";
import { canSteer, sendBabelAction } from "../../modes/babel/room";
import endSound from "../../assets/sounds/end.mp3";
import BabelScroll from "../../atoms/BabelScroll";
import BabelTopPurse from "../../atoms/BabelTopPurse";
import { primeMobileKeyboard } from "../../utils/mobileKeyboard";
import useKeepFloorWords from "../../modes/babel/floorWords";
import BabelRunButtons from "../../atoms/BabelRunButtons";
import FitText from "../../atoms/FitText";

/**
 * A floor failed with an extra life (after its animation, BabelClimb `life`):
 * all its words with their points, how far it was (LifeUsed), then the same
 * floor again.
 */
export default function BabelLifeUsed() {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const floor = useBabelStore((s) => s.floor);
  const lives = useBabelStore((s) => s.lives);
  const multi = useBabelStore((s) => s.multi);
  const result = useBabelStore((s) => s.results[s.results.length - 1]);
  const words = useLastWordsWithNames(useGameStore((s) => s.lastLevelWords), multi);
  const scores = useBabelStore((s) => s.wordScores);
  const at = useBabelStore((s) => s.results.length - 1);
  useKeepFloorWords(at, words, scores, useBabelStore((s) => s.cards));
  const myName = useGameStore((s) => s.playerName);
  const captainName = useCaptainName();
  useBabelSound(endSound);
  const mine = !multi || canSteer();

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
      <RepeatIcon />
      {t("babel.life.retry", { floor })}
    </button>
  ) : (
    <button type="button" className="btn btn--babel" disabled>
      <FitText>{t("babel.room.waitingFor", { name: captainName ?? "" })}</FitText>
    </button>
  );

  return (
    <>
      <div className="game__container babel-screen babel-screen--v4 babel-screen--floor babel-screen--life">
        <BabelPanelActions />
        <BabelTopPurse />
        <h1 className="screen-ribbon screen-ribbon--pink">
          {t("babel.life.title")}
        </h1>
        <BabelScroll>
          <BabelSideTower floor={floor} lost />
          {result && (
            <LifeUsed
              words={words}
              scores={scores}
              points={goalPoints(result)}
              goal={result.goal ?? 0}
              lives={lives}
              title={`${t("babel.floor")} ${floor}`}
              playerName={multi ? myName : undefined}
            />
          )}
          {!isMobile && <div className="babel-v4-actions">{action}</div>}
        </BabelScroll>
      </div>
      {isMobile && (
        <div className="screen-actions">
          {action}
          <BabelRunButtons />
        </div>
      )}
    </>
  );
}
