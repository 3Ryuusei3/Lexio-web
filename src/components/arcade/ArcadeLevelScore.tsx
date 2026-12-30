/**
 * INFINITO arcade, a level's points, all in one screen: its words with what
 * each one gave, in the board's order, and the sum (PointsSheet): the words,
 * what the level gave besides, the total and, apart, the game's score. Counted one by one: first the
 * words, then the rest; a tap shows it all.
 */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import PointsSheet from "../../atoms/PointsSheet";
import useFollowReveal from "../../hooks/useFollowReveal";
import useGameStore from "../../store/useGameStore";
import useTallySound, { afterFanfare } from "../../hooks/useTallySound";
import type { RoundOutcome } from "../../modes/arcade/run";
import { sfx } from "../../utils/sfx";
import { PlayedWords, Shell, useLevelExtras, useScoreLabel, useWasPerfect } from "./ArcadeBetween";
import { useWordsLine } from "../../hooks/useWordsLine";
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
  const perfect = useWasPerfect(last);
  // (an era's last level: reaching its end, in one line with the era's own)
  const era = last.eraEnd;
  const extras = useLevelExtras(last).map((x) =>
    era && x.key === "level"
      ? {
          ...x,
          label: t("arcade.era", { era: era.era }),
          detail: t("wordPoints.eraDetail", { level }),
          value: x.value + era.points,
        }
      : x,
  );
  const scoreLabel = useScoreLabel();
  const { line: wordsLine, view, setView } = useWordsLine(p.letters, last.wordScores);
  const items = [wordsLine, ...extras];

  // The words, the rest one by one and the total with the game's score
  const steps = items.length + 1;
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
  // An era's end: its chord, once it's all counted (not on coming back)
  const eraSound = done && !again && !!era;
  useEffect(() => {
    if (!eraSound) return;
    const id = setTimeout(() => sfx("era"), 300);
    return () => clearTimeout(id);
  }, [eraSound]);
  // (the screen follows the lines down as they come)
  useFollowReveal(shown, ".points-extras__item, .points-sheet__score");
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
      {t("arcade.tabNext", { level: next })}
    </button>
  );

  return (
    <Shell
      className="arcade-screen--era-score arcade-screen--level-score"
      ribbon={perfect ? t("arcade.levelPerfect", { level }) : t("arcade.levelDone", { level })}
      map={<ArcadeMap level={level} mark="done" />}
      action={action}
      onClick={done ? undefined : skip}
    >
      <div className="points-layout">
        <PlayedWords last={last} summed counting={!skipped} shown={shown > 0} settled={done} view={view} onView={setView} />
        <PointsSheet
          title={t("wordPoints.sheet.levelTitle", { level })}
          items={items}
          totalLabel={t("wordPoints.sheet.levelTotal")}
          total={p.total + (era?.points ?? 0)}
          scoreLabel={scoreLabel}
          scoreBefore={last.scoreBefore}
          score={last.scoreAfter}
          shown={shown}
          settled={done}
          instant={skipped}
        />
      </div>
    </Shell>
  );
}
