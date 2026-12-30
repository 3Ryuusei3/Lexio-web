/**
 * INFINITO arcade, a level's points, all in one screen: its words with what
 * each one gave, in the board's order, and the sum (PointsSheet): the words,
 * what the level gave besides, the total and, apart, the game's score. One
 * after another, each whole (usePointsReveal); a tap shows it all.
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
  /** The game ended here: its buttons, instead of the next level's (given
   *  `skip`, going on only shows what is still to come) */
  lost?: (skip?: () => void) => ReactNode;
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

  // Back from a later screen: all there at once, no counting again
  const [again] = useState(() => {
    const seen = countedScores.has(last);
    countedScores.add(last);
    return seen;
  });
  const { wordsIn, sheetIn, scoreIn, sounds, done, skipped, skip } = usePointsReveal({ instant: again, wait });
  // A tick with the sum and the total with the score (once per round)
  useTallySound(last, sounds, 2, skipped);
  // An era's end: its chord, once it's all counted (not on coming back)
  const eraSound = done && !again && !!era;
  useEffect(() => {
    if (!eraSound) return;
    const id = setTimeout(() => sfx("era"), 300);
    return () => clearTimeout(id);
  }, [eraSound]);
  // (the screen follows them down as they come)
  useFollowReveal(sounds, ".points-sheet__panel, .points-sheet__score");
  // (its button from the start: another one for that second was a flicker.
  // Until all is there, it only shows it)
  const action = lost?.(done ? undefined : skip) ?? (
    <button type="button" className="btn babel-climb-btn" onClick={done ? onNext : skip} autoFocus>
      {t("arcade.tabNext", { level: next })}
    </button>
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
          scoreOpen={scoreIn}
          bars={bars}
          settled={done}
          instant={skipped}
        />
      </div>
    </Shell>
  );
}
