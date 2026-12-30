/**
 * INFINITO arcade, a level's points, all in one screen: its words with what
 * each one gave, in the board's order, and the sum (PointsSheet): the words,
 * what the level gave besides, the total and, apart, the game's score. First the words
 * come in, then the sum, line by line (usePointsReveal); a tap shows it all.
 * The level a game ends in, the same (ArcadeLost).
 */
import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import PointsSheet from "../../atoms/PointsSheet";
import useFollowReveal from "../../hooks/useFollowReveal";
import useGameStore from "../../store/useGameStore";
import usePointsReveal from "../../hooks/usePointsReveal";
import useTallySound from "../../hooks/useTallySound";
import type { RoundOutcome } from "../../modes/arcade/run";
import { sfx } from "../../utils/sfx";
import { PlayedWords, Shell, useLevelExtras, useScoreLabel, useWasPerfect } from "./ArcadeBetween";
import { useWordsLine } from "../../hooks/useWordsLine";
import ArcadeMap from "./ArcadeMap";

const STEP_MS = 300;

/** The rounds whose points were already counted (on screen once) */
const countedScores = new WeakSet<RoundOutcome>();

export default function ArcadeLevelScore({
  last,
  onNext,
  lost,
  wait = false,
}: {
  last: RoundOutcome;
  onNext?: () => void;
  /** The game ended here: its buttons, instead of the next level's */
  lost?: ReactNode;
  /** Something is still over the screen (LevelFailed) */
  wait?: boolean;
}) {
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
  // (a level lost only has its words' points: they take the whole width, with
  // the two bars under them)
  const bars = !!lost && items.length === 1;

  // The words, the rest one by one and the total with the game's score
  const steps = items.length + 1;
  // Back from a later screen: all there at once, no counting again
  const [again] = useState(() => {
    const seen = countedScores.has(last);
    countedScores.add(last);
    return seen;
  });
  const { wordsIn, sheetIn, shown, done, skipped, skip } = usePointsReveal({
    words: useGameStore((st) => st.lastLevelWords.length),
    steps,
    stepMs: STEP_MS,
    instant: again,
    wait,
  });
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
  const action = !done ? (
    <button type="button" className="btn btn--ghost babel-climb-btn" onClick={skip}>
      {t("arcade.skip")}
    </button>
  ) : (
    lost ?? (
      <button type="button" className="btn babel-climb-btn" onClick={onNext} autoFocus>
        {t("arcade.tabNext", { level: next })}
      </button>
    )
  );

  return (
    <Shell
      className="arcade-screen--era-score arcade-screen--level-score"
      ribbon={lost ? t("game.lost") : perfect ? t("arcade.levelPerfect", { level }) : t("arcade.levelDone", { level })}
      tone={lost ? "pink" : "green"}
      pills={!lost}
      map={<ArcadeMap level={level} mark={lost ? "lost" : "done"} />}
      action={action}
      onClick={done ? undefined : skip}
    >
      <div className={`points-layout ${bars ? "points-layout--bars" : ""}`}>
        <PlayedWords last={last} columns={bars ? 4 : undefined} summed counting={!skipped} shown={wordsIn} settled={done} view={view} onView={setView} />
        <PointsSheet
          title={t("wordPoints.sheet.levelTitle", { level })}
          items={items}
          totalLabel={t("wordPoints.sheet.levelTotal")}
          total={p.total + (era?.points ?? 0)}
          scoreLabel={scoreLabel}
          scoreBefore={last.scoreBefore}
          score={last.scoreAfter}
          open={sheetIn}
          bars={bars}
          shown={shown}
          settled={done}
          instant={skipped}
        />
      </div>
    </Shell>
  );
}
