/**
 * INFINITO arcade, a level's points, all in one screen: its words with what
 * each one gave, in the board's order, what the level gave besides and, at
 * the foot, the total and the game's score. Counted one by one: first the
 * words, then the rest; a tap shows it all.
 */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import PointsExtras, { PointsBar } from "../../atoms/PointsExtras";
import useFollowReveal from "../../hooks/useFollowReveal";
import useGameStore from "../../store/useGameStore";
import useTallySound, { afterFanfare } from "../../hooks/useTallySound";
import type { RoundOutcome } from "../../modes/arcade/run";
import { PlayedWords, Shell, useLevelExtras, useScoreLabel } from "./ArcadeBetween";
import ArcadeMap from "./ArcadeMap";

const STEP_MS = 300;
/** The words come in, one after another */
const WORDS_MS = 850;

/** The rounds whose points were already counted (on screen once) */
const countedScores = new WeakSet<RoundOutcome>();

export default function ArcadeLevelScore({ last, onNext }: { last: RoundOutcome; onNext: () => void }) {
  const { t } = useTranslation();
  const p = last.points;
  const level = last.level;
  const next = useGameStore((s) => s.level);
  const extras = useLevelExtras(last);
  const scoreLabel = useScoreLabel();

  // The words, the rest one by one and the total with the game's score
  const steps = extras.length + 2;
  // Back from a later screen: all there at once, no counting again
  const [again] = useState(() => {
    const seen = countedScores.has(last);
    countedScores.add(last);
    return seen;
  });
  const [shown, setShown] = useState(again ? steps : 0);
  const [skipped, setSkipped] = useState(again);
  const done = shown >= steps;
  useEffect(() => {
    if (done) return;
    // The first line waits for the round's fanfare to pass
    if (shown === 0) return afterFanfare(400, () => setShown(1));
    const id = setTimeout(() => setShown((n) => n + 1), shown === 1 ? WORDS_MS : STEP_MS);
    return () => clearTimeout(id);
  }, [shown, done]);
  // A tick per line, higher each time, and the total (once per round)
  useTallySound(last, shown, steps, skipped);
  // (the screen follows the lines down as they come)
  useFollowReveal(shown, ".points-extras__item, .points-bar");
  const skip = () => {
    setSkipped(true);
    setShown(steps);
  };

  const action = !done ? (
    <button type="button" className="btn btn--ghost babel-climb-btn" onClick={skip}>
      {t("arcade.skip")}
    </button>
  ) : (
    <button type="button" className="btn babel-climb-btn" onClick={onNext} autoFocus>
      {t("arcade.tabNext", { level: next })} ›
    </button>
  );

  return (
    <Shell
      className="arcade-screen--era-score arcade-screen--level-score"
      ribbon={p.quality >= 150 ? t("arcade.levelPerfect", { level }) : t("arcade.levelDone", { level })}
      map={<ArcadeMap level={level} mark="done" />}
      action={action}
      onClick={done ? undefined : skip}
    >
      <div className="points-layout">
        <PlayedWords last={last} counting={!skipped} shown={shown > 0} settled={done} />
        <div className="points-layout__side">
          <PointsExtras items={extras} title={t("wordPoints.besides")} shown={shown - 1} instant={skipped} />
          <PointsBar
            gained={p.total}
            label={scoreLabel}
            from={last.scoreBefore}
            score={last.scoreAfter}
            shown={done}
            instant={skipped}
          />
        </div>
      </div>
    </Shell>
  );
}
