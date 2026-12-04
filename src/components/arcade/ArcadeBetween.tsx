/**
 * INFINITO arcade between rounds, like BABEL between floors: first where
 * the round's points come from (line by line), then the antesala (the
 * era, the numbers, the last words, the next level and its challenges).
 * An era's last level shows the era's prize instead of the antesala; a
 * life spent shows its own screen. The lobby (GameLobby) keeps preparing
 * the next round meanwhile.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import BabelPanel from "../../atoms/BabelPanel";
import BabelScroll from "../../atoms/BabelScroll";
import LevelJump from "../../atoms/LevelJump";
import StatBox from "../../atoms/StatBox";
import WordListDisplay from "../../atoms/WordListDisplay";
import SegmentedTabs from "../../atoms/SegmentedTabs";
import { HeartIcon } from "../../atoms/BabelFloorBar";
import BabelPanelActions from "../babel/BabelPanelActions";
import useArcadeStore from "../../store/useArcadeStore";
import useGameStore from "../../store/useGameStore";
import useMobileLayout from "../../hooks/useMobileLayout";
import {
  ALL_THREE_FROM,
  ERA_END_SECONDS,
  eraLevels,
  mechanicsRange,
  isInfiniteEra,
  newMechanicsOf,
  objectivePct,
} from "../../modes/arcade/eras";
import ArcadeNewChallenge from "./ArcadeChallengeDemo";
import { THRESHOLD_LEN } from "../../modes/arcade";
import { CHALLENGE_SHARE, POINTS_PER_LEVEL } from "../../modes/arcade/scoring";
import type { RoundOutcome } from "../../modes/arcade/run";
import {
  ArcadeEraStrip,
  ArcadeNextPanel,
  ArcadeRetosPanel,
  ArcadeStats,
  ArcadeTopPills,
  ArcadeDifficultyOnly,
  fmtNum,
  fmtRacha,
  useEraName,
} from "./ArcadeParts";

const STEP_MS = 300;
const COUNT_MS = 520;

type Step = "score" | "summary" | "era" | "life";

interface Props {
  /** Starts the next round (the lobby's button) */
  onAdvance: () => void;
  canAdvance: boolean;
}

export default function ArcadeBetween({ onAdvance, canAdvance }: Props) {
  const last = useArcadeStore((s) => s.last);
  const [step, setStep] = useState<Step>(last?.repeat ? "life" : "score");
  if (!last) return null;
  if (step === "life") return <ArcadeLifeUsed last={last} onAdvance={onAdvance} canAdvance={canAdvance} />;
  if (step === "score")
    return <ArcadeRoundScore last={last} onNext={() => setStep(last.eraEnd ? "era" : "summary")} />;
  if (step === "era")
    return <ArcadeEraEnd last={last} onAdvance={onAdvance} canAdvance={canAdvance} onBack={() => setStep("score")} />;
  return <ArcadeSummary last={last} onAdvance={onAdvance} canAdvance={canAdvance} onBack={() => setStep("score")} />;
}

/** The box every screen shares: corner buttons, pills, ribbon, content and
 *  the action (phones: stuck to the bottom) */
export function Shell({
  ribbon,
  tone = "green",
  className = "",
  action,
  onClick,
  pills = true,
  children,
}: {
  ribbon: ReactNode;
  tone?: "green" | "pink";
  className?: string;
  action: ReactNode;
  onClick?: () => void;
  /** Lives and streak on top (the end screen: just the difficulty) */
  pills?: boolean;
  children: ReactNode;
}) {
  const isMobile = useMobileLayout();
  return (
    <>
      <div
        className={`game__container babel-screen babel-screen--v4 babel-screen--floor arcade-screen ${className}`}
        onClick={onClick}
      >
        <BabelPanelActions />
        {pills ? <ArcadeTopPills /> : <ArcadeDifficultyOnly />}
        <h1 className={`screen-ribbon screen-ribbon--${tone}`}>{ribbon}</h1>
        <BabelScroll>
          {children}
          {!isMobile && <div className="babel-v4-actions">{action}</div>}
        </BabelScroll>
      </div>
      {isMobile && <div className="screen-actions">{action}</div>}
    </>
  );
}

function StartButton({
  label,
  onAdvance,
  canAdvance,
  onBack,
}: {
  label: string;
  onAdvance: () => void;
  canAdvance: boolean;
  onBack?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="arcade-actions">
      {onBack && (
        <button type="button" className="btn arcade-actions__back" onClick={onBack} aria-label={t("arcade.seeScore")}>
          ‹
        </button>
      )}
      <button
        type="button"
        className={`btn babel-climb-btn ${canAdvance ? "" : "button-disabled"}`}
        disabled={!canAdvance}
        onClick={onAdvance}
        autoFocus
      >
        ▲ {label}
      </button>
    </div>
  );
}

// ── Step 1: the round's points ───────────────────────────────────────────

interface Line {
  key: string;
  kind: "line" | "sub" | "mult" | "total";
  label: string;
  detail?: string;
  value: number;
}

function ArcadeRoundScore({ last, onNext }: { last: RoundOutcome; onNext: () => void }) {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const p = last.points;
  const level = last.level;

  const lines = useMemo(() => {
    const ls: Line[] = [];
    const add = (l: Line) => l.value > 0 && ls.push(l);
    add({ key: "letters", kind: "line", label: t("arcade.rowLetters"), detail: t("arcade.rowLettersDetail", { n: last.wordsFound }), value: p.letters });
    add({ key: "level", kind: "line", label: t("arcade.rowLevel"), detail: t("arcade.rowLevelDetail", { level, x: POINTS_PER_LEVEL }), value: p.level });
    add({ key: "challenges", kind: "line", label: t("arcade.rowChallenges"), detail: t("arcade.rowChallengesDetail", { n: last.mechanics, pct: Math.round(CHALLENGE_SHARE * 100) }), value: p.challenges });
    add({ key: "speed", kind: "line", label: t("arcade.rowSpeed"), detail: t("arcade.rowSpeedDetail", { s: last.secondsLeft, total: last.roundTime, pct: last.roundTime ? Math.round((100 * last.secondsLeft) / last.roundTime) : 0 }), value: p.speed });
    add({ key: "quality", kind: "line", label: t("arcade.rowQuality"), detail: t("arcade.rowQualityDetail", { pct: last.completionPct }), value: p.quality });
    add({ key: "threshold", kind: "line", label: t("arcade.rowThreshold"), detail: t("arcade.rowThresholdDetail"), value: p.threshold });
    ls.push({ key: "sub", kind: "sub", label: t("arcade.subtotal"), value: p.subtotal });
    if (p.racha !== 1) ls.push({ key: "mult", kind: "mult", label: t("arcade.multipliers"), detail: t("arcade.rachaDetail"), value: p.racha });
    ls.push({ key: "total", kind: "total", label: t("arcade.levelTotal", { level }), value: p.total });
    if (last.eraEnd) ls.push({ key: "era", kind: "line", label: t("arcade.rowEra", { era: last.eraEnd.era }), value: last.eraEnd.points });
    return ls;
  }, [last, p, level, t]);

  const steps = lines.length + 1;
  const [shown, setShown] = useState(0);
  const [skipped, setSkipped] = useState(false);
  const done = shown >= steps;
  useEffect(() => {
    if (done) return;
    const id = setTimeout(() => setShown((n) => n + 1), shown === 0 ? 400 : STEP_MS);
    return () => clearTimeout(id);
  }, [shown, done]);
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
  const renderLine = (l: Line) => {
    if (lines.indexOf(l) >= shown) return null;
    return (
      <li key={l.key} className={`babel-row babel-score__line babel-row--${l.kind} arcade-score__line ${skipped ? "is-instant" : ""}`}>
        <span className="babel-score__label">
          <span>
            {l.label} {l.detail && <small>{l.detail}</small>}
          </span>
        </span>
        <b className="babel-score__points">
          {l.kind === "mult" ? fmtRacha(l.value) : <CountUp to={l.value} instant={skipped} signed={l.kind === "line"} />}
        </b>
      </li>
    );
  };
  const run = done ? (
    <div className={`babel-score__run ${skipped ? "is-instant" : ""}`}>
      <span>{t("arcade.run")}</span>
      <b>
        <CountUp to={last.scoreAfter} from={last.scoreBefore} instant={skipped} />
      </b>
    </div>
  ) : null;

  const action = !done ? (
    <button type="button" className="btn btn--ghost babel-climb-btn" onClick={skip}>
      {t("arcade.skip")}
    </button>
  ) : (
    <button type="button" className="btn babel-climb-btn" onClick={onNext} autoFocus>
      {last.eraEnd ? t("arcade.seeEra") : t("arcade.seeSummary")} ›
    </button>
  );

  return (
    <Shell
      className="babel-screen--score"
      ribbon={last.points.quality >= 150 ? t("arcade.levelPerfect", { level }) : t("arcade.levelDone", { level })}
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

// ── Step 2: the antesala ─────────────────────────────────────────────────

function ArcadeSummary({
  last,
  onAdvance,
  canAdvance,
  onBack,
}: {
  last: RoundOutcome;
  onAdvance: () => void;
  canAdvance: boolean;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const level = useGameStore((s) => s.level);
  const lastLevelWords = useGameStore((s) => s.lastLevelWords);
  const [tab, setTab] = useState<"summary" | "next">("summary");
  const action = (
    <StartButton label={t("arcade.startLevel", { level })} onAdvance={onAdvance} canAdvance={canAdvance} onBack={onBack} />
  );
  return (
    <Shell
      ribbon={last.points.quality >= 150 ? t("arcade.levelPerfect", { level: last.level }) : t("arcade.levelDone", { level: last.level })}
      action={action}
    >
      <ArcadeEraStrip level={level} />
      {isMobile && (
        <SegmentedTabs
          tabs={[
            { key: "summary", label: t("arcade.tabSummary") },
            { key: "next", label: t("arcade.tabNext", { level }) },
          ]}
          active={tab}
          onChange={setTab}
        />
      )}
      {isMobile && tab === "next" ? (
        <div className="babel-v4-panels arcade-panels arcade-panels--next">
          <ArcadeNextPanel />
          <ArcadeRetosPanel />
        </div>
      ) : (
        <>
          <ArcadeStats points={last.gained} />
          <div className="babel-v4-panels babel-v4-panels--floor arcade-panels">
            <div className="babel-v4-words">
              <WordListDisplay lastLevelWords={lastLevelWords} columns={3} />
            </div>
            {!isMobile && <ArcadeNextPanel />}
            {!isMobile && <ArcadeRetosPanel />}
          </div>
        </>
      )}
    </Shell>
  );
}

// ── An era's end: its prize, and the next era ────────────────────────────

function ArcadeEraEnd({
  last,
  onAdvance,
  canAdvance,
  onBack,
}: {
  last: RoundOutcome;
  onAdvance: () => void;
  canAdvance: boolean;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const eraName = useEraName();
  const end = last.eraEnd!;
  const next = end.era + 1;
  const nextLevels = eraLevels(next);
  const from = nextLevels[0];
  const to = nextLevels[nextLevels.length - 1];
  const fresh = newMechanicsOf(next);
  // What it gave back on top of the −2 s (shown apart)
  const back = end.seconds + ERA_END_SECONDS;
  const rows: { key: string; label: string; detail?: string; value: ReactNode }[] = [
    { key: "end", label: t("arcade.eraEndRow"), detail: t("arcade.eraEndRowDetail"), value: `−${ERA_END_SECONDS} ${t("common.seconds")}` },
    ...(back > 0
      ? [
          {
            key: "bonus",
            label: t("arcade.eraBonusRow"),
            detail: t("arcade.eraBonusDetail", { n: end.roundsAt90 }) + (end.lifeUsed ? "" : ` · ${t("arcade.noLife")}`),
            value: `+${back} ${t("common.seconds")}`,
          },
        ]
      : []),
    ...(end.lifeGained
      ? [
          {
            key: "life",
            label: t("arcade.lifeRow"),
            detail: t("arcade.lifeRowDetail"),
            value: (
              <>
                +1 <HeartIcon />
              </>
            ),
          },
        ]
      : []),
    { key: "points", label: t("arcade.eraPointsRow"), detail: t("arcade.eraPointsDetail", { era: end.era }), value: `+${fmtNum(end.points)}` },
  ];
  const action = (
    <StartButton
      label={isInfiniteEra(next) ? t("arcade.startInfinite") : t("arcade.startEra", { era: next })}
      onAdvance={onAdvance}
      canAdvance={canAdvance}
      onBack={onBack}
    />
  );
  // The era's points: its rounds and its prize
  const eraTotal = end.rounds.reduce((sum, r) => sum + r.points, 0) + end.points;
  const goals = nextLevels.map(objectivePct);
  const [fewest, most] = mechanicsRange(next);
  const cells: { key: string; label: string; value: ReactNode; goal?: boolean }[] = [
    { key: "levels", label: t("arcade.eraLevels"), value: `${from}–${to}` },
    { key: "goal", label: t("arcade.eraGoal"), value: `${goals[0]}–${goals[goals.length - 1]} %`, goal: true },
    { key: "retos", label: t("arcade.eraChallengesPerLevel"), value: fewest === most ? fewest : `${fewest}–${most}` },
    { key: "threshold", label: t("arcade.eraThreshold"), value: t("arcade.eraThresholdLetters", { n: THRESHOLD_LEN(next) }) },
  ];
  return (
    <Shell ribbon={t("arcade.eraDone", { era: end.era })} action={action}>
      <ArcadeEraStrip level={last.level} mark="done" />
      <ArcadeStats points={eraTotal} pointsLabel={t("arcade.statEraPoints")} />
      <div className="babel-v4-panels arcade-panels arcade-panels--era">
        <div className="arcade-era-col">
          <BabelPanel tone="yellow" label={t("arcade.eraRoundsPanel")} className="babel-score__box">
            <ul className="babel-summary__rows arcade-era-rounds">
              {end.rounds.map((r, i) => (
                <li
                  key={`${r.level}-${i}`}
                  className={`babel-row babel-score__line babel-row--line arcade-score__line ${r.passed ? "" : "is-failed"}`}
                >
                  <span className="babel-score__label">
                    <span>
                      {t("arcade.eraRoundLevel", { level: r.level })}{" "}
                      <small>
                        {r.completionPct} %
                        {r.isPerfect ? ` · ${t("arcade.eraRoundPerfect")}` : ""}
                        {r.passed ? ` · ${t("arcade.racha", { x: fmtRacha(r.rachaAfter).slice(1) })}` : ` · ${t("arcade.eraRoundLife")}`}
                      </small>
                    </span>
                  </span>
                  <b className="babel-score__points">+{fmtNum(r.points)}</b>
                </li>
              ))}
            </ul>
          </BabelPanel>
          <BabelPanel tone="green" label={t("arcade.eraPrize")} className="babel-score__box">
            <ul className="babel-summary__rows">
              {rows.map((r) => (
                <li key={r.key} className="babel-row babel-score__line babel-row--line arcade-score__line">
                  <span className="babel-score__label">
                    <span>
                      {r.label} {r.detail && <small>{r.detail}</small>}
                    </span>
                  </span>
                  <b className="babel-score__points">{r.value}</b>
                </li>
              ))}
              <li className="babel-row babel-score__line babel-row--total arcade-score__line">
                <span className="babel-score__label">
                  <span>{t("arcade.eraTotal", { era: end.era })}</span>
                </span>
                <b className="babel-score__points">{fmtNum(eraTotal)}</b>
              </li>
            </ul>
          </BabelPanel>
        </div>
        <BabelPanel
          label={`${eraName(next)}${fresh.length ? ` · ${fresh.map((k) => t(`mechanicChips.${k}.short`)).join(" + ")}` : ""}`}
          className="arcade-next-era"
        >
          {fresh.length > 0 ? (
            <div className="arcade-newretos">
              {fresh.map((k) => (
                <ArcadeNewChallenge key={k} id={k} />
              ))}
            </div>
          ) : (
            <p className="babel-panel__empty">
              {t("arcade.infiniteEraDesc", { level: ALL_THREE_FROM })}
            </p>
          )}
          <dl className="babel-next-panel__grid" data-cells={cells.length} style={{ "--cells": 2 } as React.CSSProperties}>
            {cells.map((c) => (
              <div key={c.key} className={`babel-next-panel__cell ${c.goal ? "is-goal" : ""}`}>
                <dt>{c.label}</dt>
                <dd>{c.value}</dd>
              </div>
            ))}
          </dl>
        </BabelPanel>
      </div>
    </Shell>
  );
}

// ── A life spent: the same level again ───────────────────────────────────

function ArcadeLifeUsed({
  last,
  onAdvance,
  canAdvance,
}: {
  last: RoundOutcome;
  onAdvance: () => void;
  canAdvance: boolean;
}) {
  const { t } = useTranslation();
  const lastLevelWords = useGameStore((s) => s.lastLevelWords);
  const lives = useArcadeStore((s) => s.run.lives);
  const missed = lastLevelWords.filter((w) => !w.guessed);
  const action = (
    <div className="arcade-actions">
      <button
        type="button"
        className={`btn babel-climb-btn arcade-repeat-btn ${canAdvance ? "" : "button-disabled"}`}
        disabled={!canAdvance}
        onClick={onAdvance}
        autoFocus
      >
        ⟳ {t("arcade.repeatLevel", { level: last.level })}
      </button>
    </div>
  );
  return (
    <Shell ribbon={t("arcade.lifeTitle")} tone="pink" action={action} className="arcade-screen--life">
      <ArcadeEraStrip level={last.level} mark="repeat" />
      <div className="arcade-life">
        <span className="arcade-life__tile" aria-hidden="true">
          <HeartIcon />
        </span>
        <div className="arcade-life__text">
          <p>{t("arcade.lifeText", { level: last.level })}</p>
          <small>{lives === 0 ? t("arcade.lifeNoneLeft") : t("arcade.lifeRachaReset")}</small>
        </div>
      </div>
      <div className="stat-grid babel-v4-stats arcade-life__stats">
        <StatBox accent="yellow" label={t("arcade.statPoints")} value={last.letterPoints} size="sm" />
        <StatBox accent="cyan" label={t("arcade.statGoal")} value={last.goalPoints} size="sm" />
        <StatBox accent="pink" label={t("arcade.statMissing")} value={`${Math.max(0, last.goalPoints - last.letterPoints)} ${t("arcade.pts")}`} size="sm" />
        <StatBox accent="green" label={t("arcade.statLives")} value={lives} size="sm" icon={<HeartIcon />} />
      </div>
      <div className="babel-v4-words arcade-life__words">
        <WordListDisplay
          lastLevelWords={missed}
          columns={4}
          title={t("arcade.missed", { n: missed.length })}
        />
      </div>
    </Shell>
  );
}

/** A number counting up from `from` to `to` */
function CountUp({ to, from = 0, instant = false, signed = false }: { to: number; from?: number; instant?: boolean; signed?: boolean }) {
  const [n, setN] = useState(instant ? to : from);
  useEffect(() => {
    if (instant) {
      setN(to);
      return;
    }
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / COUNT_MS);
      setN(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, from, instant]);
  return <>{signed ? `+${fmtNum(n)}` : fmtNum(n)}</>;
}
