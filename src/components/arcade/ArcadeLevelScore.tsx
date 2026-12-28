/**
 * INFINITO arcade, a level's points: the era's end table with one column
 * (same place, size and rows: ArcadeScoreRows), counted up one by one; at
 * its foot the level's total and the game's score. The rows open once all
 * is counted. Beside it (phones, under it) the level's words.
 */
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import BabelPanel from "../../atoms/BabelPanel";
import useFollowReveal from "../../hooks/useFollowReveal";
import useGameStore from "../../store/useGameStore";
import useMobileLayout from "../../hooks/useMobileLayout";
import useTallySound, { afterFanfare } from "../../hooks/useTallySound";
import { isThreshold } from "../../modes/arcade/eras";
import type { RoundOutcome } from "../../modes/arcade/run";
import { POINTS_PER_LEVEL, SCORE_GROUPS, groupPoints } from "../../modes/arcade/scoring";
import { PlayedWords, Shell } from "./ArcadeBetween";
import ArcadeMap from "./ArcadeMap";
import { fmtNum } from "./ArcadeParts";
import ArcadeScoreRows from "./ArcadeScoreRows";
import CountUp from "../../atoms/CountUp";

const STEP_MS = 300;

/** The rounds whose points were already counted (on screen once) */
const countedScores = new WeakSet<RoundOutcome>();

export default function ArcadeLevelScore({ last, onNext }: { last: RoundOutcome; onNext: () => void }) {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const p = last.points;
  const level = last.level;
  const next = useGameStore((s) => s.level);
  const groups = useMemo(() => SCORE_GROUPS.filter((g) => groupPoints(g, p) !== 0), [p]);

  // The groups, the total and the game's score
  const steps = groups.length + 2;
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
    const id = setTimeout(() => setShown((n) => n + 1), STEP_MS);
    return () => clearTimeout(id);
  }, [shown, done]);
  // A tick per line, higher each time, and the total (once per round)
  useTallySound(last, shown, steps, skipped);
  // (the screen follows the lines down as they come)
  useFollowReveal(shown, ".arcade-era-row, .is-total, .is-score");
  const skip = () => {
    setSkipped(true);
    setShown(steps);
  };

  // The first part of a group says what was done in this level
  const own: Record<string, string> = {
    letters: t("arcade.eraTable.own.letters", { count: last.wordsFound }),
    speed: t("arcade.eraTable.own.speed", { s: last.secondsLeft }),
    quality: t("arcade.eraTable.own.quality", { pct: last.completionPct }),
    level: t("arcade.colLevel", { level }),
  };
  // Every row is there from the start (the ones still to come, unseen, with
  // their lines): the box has its final size at once
  const rows = groups.map((g, i) => {
    const value = groupPoints(g, p);
    const pending = i >= shown;
    return {
      key: g.key,
      pending,
      cells: [pending ? `+${fmtNum(value)}` : <CountUp key="n" to={value} instant={skipped} signed />],
      facts: g.parts
        .filter((x) => x.of(p) !== 0)
        .map((x) => ({
          label: own[x.key] ?? t(`arcade.eraTable.parts.${x.key}`),
          value: x.key === "level" ? `× ${POINTS_PER_LEVEL}` : `+${fmtNum(x.of(p))}`,
        })),
    };
  });
  const totalPending = shown <= groups.length;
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
      <div className="arcade-era-score">
        <BabelPanel tone="yellow" label={t("arcade.levelBreakdown", { level })} className="arcade-era-breakdown">
          <table className="arcade-era-table arcade-era-table--open arcade-era-table--score arcade-era-table--level">
            <thead>
              <tr>
                <th scope="col">
                  <small>{t("arcade.eraTable.hint")}</small>
                </th>
                <th scope="col" className={isThreshold(level) ? "is-threshold" : ""}>
                  <span>{t("arcade.colLevel", { level })}</span>
                  <small>{p.quality >= 150 ? t("arcade.eraRoundPerfect") : `${last.completionPct} %`}</small>
                </th>
              </tr>
            </thead>
            <tbody>
              <ArcadeScoreRows rows={rows} canOpen={done} />
              {!isMobile && (
                <tr className={`arcade-era-row__room ${totalPending ? "is-pending" : ""}`} aria-hidden="true">
                  <td colSpan={2} />
                </tr>
              )}
              <tr className={`is-total ${totalPending ? "is-pending" : ""}`} aria-hidden={totalPending || undefined}>
                <th scope="row">{t("arcade.colTotal")}</th>
                <td>{totalPending ? fmtNum(p.total) : <CountUp to={p.total} instant={skipped} />}</td>
              </tr>
              <tr className={`is-score ${done ? "" : "is-pending"}`} aria-hidden={!done || undefined}>
                <th scope="row">{t("arcade.run")}</th>
                <td>{done ? <CountUp to={last.scoreAfter} from={last.scoreBefore} instant={skipped} /> : fmtNum(last.scoreAfter)}</td>
              </tr>
            </tbody>
          </table>
        </BabelPanel>
        <PlayedWords level={level} />
      </div>
    </Shell>
  );
}
