/**
 * ARCHIVED (December 2026), kept on purpose: the level's points line by
 * line (letters, golden words, MODO LEXIO, level, speed…). It opened an
 * era's end, before the era's table; now the table comes at once. To bring
 * it back: ERA_END_SCREENS = true in ArcadeBetween.tsx.
 * The levels' own screen is ArcadeLevelScore.
 */
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import BabelPanel from "../../atoms/BabelPanel";
import LevelJump from "../../atoms/LevelJump";
import useFollowReveal from "../../hooks/useFollowReveal";
import useMobileLayout from "../../hooks/useMobileLayout";
import useTallySound, { afterFanfare } from "../../hooks/useTallySound";
import type { RoundOutcome } from "../../modes/arcade/run";
import { CHALLENGE_SHARE, PERFECT_SHARE, POINTS_PER_LEVEL } from "../../modes/arcade/scoring";
import { Shell, useWasPerfect } from "./ArcadeBetween";
import { fmtNum } from "./ArcadeParts";
import CountUp from "../../atoms/CountUp";

const STEP_MS = 300;

interface Line {
  key: string;
  kind: "line" | "total";
  label: string;
  detail?: string;
  value: number;
}

/** The rounds whose points were already counted (on screen once) */
const countedScores = new WeakSet<RoundOutcome>();

export default function ArcadeRoundScoreLines({ last, onNext }: { last: RoundOutcome; onNext: () => void }) {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const p = last.points;
  const level = last.level;
  const perfect = useWasPerfect(last);

  const lines = useMemo(() => {
    const ls: Line[] = [];
    const add = (l: Line) => l.value > 0 && ls.push(l);
    // (MODO LEXIO, the era's FICHA DE ORO and the golden word on lines of
    // their own)
    const lexio = p.lexio ?? 0;
    const gold = p.gold ?? 0;
    const golden = p.golden ?? 0;
    add({ key: "letters", kind: "line", label: t("arcade.rowLetters"), detail: t("arcade.rowLettersDetail", { n: last.wordsFound }), value: p.letters - lexio - gold - golden });
    add({ key: "golden", kind: "line", label: t("arcade.rowGolden"), detail: t("arcade.rowGoldenDetail"), value: golden });
    add({ key: "lexio", kind: "line", label: t("arcade.rowLexio"), detail: t("arcade.rowLexioDetail"), value: lexio });
    add({ key: "gold", kind: "line", label: t("arcade.rules.goldTile.name"), detail: t("arcade.rowGoldDetail"), value: gold });
    add({ key: "level", kind: "line", label: t("arcade.rowLevel"), detail: t("arcade.rowLevelDetail", { level, x: POINTS_PER_LEVEL }), value: p.level });
    add({ key: "challenges", kind: "line", label: t("arcade.rowChallenges"), detail: t("arcade.rowChallengesDetail", { n: last.mechanics, pct: Math.round(CHALLENGE_SHARE * 100) }), value: p.challenges });
    add({ key: "speed", kind: "line", label: t("arcade.rowSpeed"), detail: t("arcade.rowSpeedDetail", { s: last.secondsLeft, total: last.roundTime, pct: last.roundTime ? Math.round((100 * last.secondsLeft) / last.roundTime) : 0 }), value: p.speed });
    add({ key: "quality", kind: "line", label: t("arcade.rowQuality"), detail: t("arcade.rowQualityDetail", { pct: last.completionPct }), value: p.quality });
    add({ key: "threshold", kind: "line", label: t("arcade.rowThreshold"), detail: t("arcade.rowThresholdDetail"), value: p.threshold });
    add({ key: "perfect", kind: "line", label: t("arcade.rowPerfect"), detail: t("arcade.rowPerfectDetail", { pct: Math.round(PERFECT_SHARE * 100) }), value: p.perfect ?? 0 });
    ls.push({ key: "total", kind: "total", label: t("arcade.levelTotal", { level }), value: p.total });
    if (last.eraEnd) ls.push({ key: "era", kind: "line", label: t("arcade.rowEra", { era: last.eraEnd.era }), value: last.eraEnd.points });
    return ls;
  }, [last, p, level, t]);

  const steps = lines.length + 1;
  // Back from a later screen: the lines all there at once, no counting again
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
  useFollowReveal(shown);
  const skip = () => {
    setSkipped(true);
    setShown(steps);
  };

  const rows = lines.filter((l) => l.kind === "line" && l.key !== "era");
  const sums = lines.filter((l) => l.kind !== "line" || l.key === "era");
  const head = (
    <li className="babel-score__head arcade-score__head" aria-hidden="true">
      <span />
      <span>{t("arcade.colPoints")}</span>
    </li>
  );
  // Every line is there from the start (the ones still to come, hidden): the
  // box has its final size at once and the page doesn't grow line by line
  // (it overflowed until the scale caught up)
  const renderLine = (l: Line) => {
    const pending = lines.indexOf(l) >= shown;
    return (
      <li
        key={l.key}
        className={`babel-row babel-score__line babel-row--${l.kind} arcade-score__line ${skipped ? "is-instant" : ""} ${pending ? "is-pending" : ""}`}
        aria-hidden={pending || undefined}
      >
        <span className="babel-score__label">
          <span>
            {l.label} {l.detail && <small>{l.detail}</small>}
          </span>
        </span>
        <b className="babel-score__points">
          {pending ? (
            fmtNum(l.value)
          ) : (
            <CountUp to={l.value} instant={skipped} signed={l.kind === "line"} />
          )}
        </b>
      </li>
    );
  };
  const run = (
    <div className={`babel-score__run ${skipped ? "is-instant" : ""} ${done ? "" : "is-pending"}`} aria-hidden={!done || undefined}>
      <span>{t("arcade.run")}</span>
      <b>{done ? <CountUp to={last.scoreAfter} from={last.scoreBefore} instant={skipped} /> : fmtNum(last.scoreAfter)}</b>
    </div>
  );

  const action = !done ? (
    <button type="button" className="btn btn--ghost babel-climb-btn" onClick={skip}>
      {t("arcade.skip")}
    </button>
  ) : (
    <button type="button" className="btn babel-climb-btn" onClick={onNext} autoFocus>
      {last.eraEnd ? t("arcade.seeEra") : t("arcade.seeSummary")}
    </button>
  );

  return (
    <Shell
      className="babel-screen--score"
      ribbon={perfect ? t("arcade.levelPerfect", { level }) : t("arcade.levelDone", { level })}
      action={action}
      onClick={done ? undefined : skip}
    >
      <div className="babel-choice__head babel-summary__jump">
        <LevelJump from={level} to={level + 1} hidePlus />
      </div>
      <div className={`babel-score arcade-score ${isMobile ? "" : "babel-score--split"}`}>
        <BabelPanel label={t("arcade.roundPoints")} className="babel-score__box">
          <ul className="babel-summary__rows">
            {head}
            {(isMobile ? lines : rows).map(renderLine)}
          </ul>
        </BabelPanel>
        {!isMobile && (
          <div className="babel-score__side">
            <BabelPanel label={t("arcade.roundTotal")} className="babel-score__box">
              <ul className="babel-summary__rows">
                {head}
                {sums.map(renderLine)}
              </ul>
            </BabelPanel>
            {run}
          </div>
        )}
      </div>
      {isMobile && run}
    </Shell>
  );
}
