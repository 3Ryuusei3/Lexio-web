/**
 * INFINITO arcade between rounds, like BABEL between floors: first where
 * the round's points come from (line by line), then the antesala (the
 * era, the numbers, the last words, the next level and its challenges).
 * An era's last level shows the era's prize (and what the next era brings)
 * instead of the antesala; a life spent, or the era's RED, shows its own
 * screen. The lobby (GameLobby) keeps preparing the next round meanwhile.
 */
import useFollowReveal from "../../hooks/useFollowReveal";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import BabelPanel from "../../atoms/BabelPanel";
import BabelScroll from "../../atoms/BabelScroll";
import LevelJump from "../../atoms/LevelJump";
import StatBox from "../../atoms/StatBox";
import WordListDisplay from "../../atoms/WordListDisplay";
import { HeartIcon } from "../../atoms/BabelFloorBar";
import BabelPanelActions from "../babel/BabelPanelActions";
import MechanicsModal from "../../atoms/MechanicsModal";
import useArcadeStore from "../../store/useArcadeStore";
import useGameStore from "../../store/useGameStore";
import useMobileLayout from "../../hooks/useMobileLayout";
import useArcadeEraRules from "../../hooks/useArcadeEraRules";
import { activeMechanics, arcadeObjectivePct } from "../../modes/arcade";
import { groupGoalDelta, useGroupSize } from "../../modes/groupGoal";
import { ModeWelcome, WelcomeCards, WelcomeFacts, WelcomeActions, WelcomePair, WelcomeSection } from "../ModeWelcome";
import useLastWordsWithNames from "../../hooks/useLastWordsWithNames";
import { sfx } from "../../utils/sfx";
import useTallySound, { afterFanfare } from "../../hooks/useTallySound";
import { ERA_END_SECONDS, eraOf, isInfiniteEra, isThreshold } from "../../modes/arcade/eras";
import {
  CHALLENGE_SHARE,
  POINTS_PER_LEVEL,
  nextRachaTier,
  type RoundScore,
} from "../../modes/arcade/scoring";
import type { EraEnd, RoundOutcome } from "../../modes/arcade/run";
import {
  ArcadeEraRulesPanel,
  ArcadeEraStrip,
  ArcadeNextPanel,
  ArcadeRetosPanel,
  ArcadeStats,
  ArcadeTopPills,
  markNewChallengeSeen,
  usePendingNewChallenge,
  ArcadeDifficultyOnly,
  ArcadeModeLine,
  fmtNum,
  fmtRacha,
} from "./ArcadeParts";

const STEP_MS = 300;
const COUNT_MS = 520;

type Step = "score" | "eraScore" | "summary" | "era" | "life";

interface Props {
  /** Starts the next round (the lobby's button) */
  onAdvance: () => void;
  canAdvance: boolean;
  /** A room's phone: the host starts the next round */
  waiting?: boolean;
}

/** A room's phone: instead of starting the level, it waits for the host */
const WaitingContext = createContext(false);

export function WaitingForHost() {
  const { t } = useTranslation();
  return (
    <div className="score__container--box dark arcade-waiting">
      <p className="txt-center">{t("game.waitingForHost")}</p>
    </div>
  );
}

/** The last round's words (rooms: with who found each one) */
function useLastWords() {
  const lastLevelWords = useGameStore((s) => s.lastLevelWords);
  const isMulti = useGameStore((s) => s.players) === "multi";
  return useLastWordsWithNames(lastLevelWords, isMulti);
}

/** Rooms: my words marked in the list */
function useMyName() {
  const isMulti = useGameStore((s) => s.players) === "multi";
  const name = useGameStore((s) => s.playerName);
  return isMulti ? name : undefined;
}

export default function ArcadeBetween({ onAdvance, canAdvance, waiting = false }: Props) {
  return (
    <WaitingContext.Provider value={waiting}>
      <ArcadeSteps onAdvance={onAdvance} canAdvance={canAdvance} />
    </WaitingContext.Provider>
  );
}

function ArcadeSteps({ onAdvance, canAdvance }: Props) {
  const last = useArcadeStore((s) => s.last);
  const [step, setStep] = useState<Step>(last?.repeat ? "life" : "score");
  if (!last) return null;
  if (step === "life") return <ArcadeLifeUsed last={last} onAdvance={onAdvance} canAdvance={canAdvance} />;
  if (step === "score")
    return <ArcadeRoundScore last={last} onNext={() => setStep(last.eraEnd ? "eraScore" : "summary")} />;
  // An era's end: what it gave, alone; then the summary with what comes
  if (step === "eraScore")
    return <ArcadeEraScore last={last} onNext={() => setStep("era")} onBack={() => setStep("score")} />;
  if (step === "era")
    return <ArcadeEraEnd last={last} onAdvance={onAdvance} canAdvance={canAdvance} onBack={() => setStep("eraScore")} />;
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
  tone?: "green" | "pink" | "yellow";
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
        {pills ? <ArcadeTopPills /> : !isMobile && <ArcadeDifficultyOnly />}
        <h1 className={`screen-ribbon screen-ribbon--${tone}`}>{ribbon}</h1>
        <BabelScroll>
          {!pills && isMobile && <ArcadeModeLine />}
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
  const waiting = useContext(WaitingContext);
  // A challenge seen for the first time this game: its card first (once:
  // closed in any way it's seen), and its ENTENDIDO starts the level
  const pendingNew = usePendingNewChallenge();
  const [cardOpen, setCardOpen] = useState(false);
  const [, setSeenTick] = useState(0);
  const start = () => {
    if (pendingNew) setCardOpen(true);
    else onAdvance();
  };
  return (
    <div className="arcade-actions">
      {pendingNew && (
        <MechanicsModal
          isOpen={cardOpen}
          // Closed with the X or outside: seen too (it doesn't come back
          // on the next tap of SIGUIENTE NIVEL), the level doesn't start
          setModalOpen={(open) => {
            if (!open) {
              markNewChallengeSeen(pendingNew.key);
              setSeenTick((n) => n + 1);
            }
            setCardOpen(open);
          }}
          mechanicType={pendingNew.id}
          kicker={t("arcade.newChallengeKicker")}
          primaryLabel={t("arcade.newChallengeStart")}
          onUnderstood={() => {
            markNewChallengeSeen(pendingNew.key);
            setSeenTick((n) => n + 1);
            if (canAdvance) onAdvance();
          }}
        />
      )}
      {onBack && (
        <button type="button" className="btn arcade-actions__back" onClick={onBack} aria-label={t("arcade.seeScore")}>
        <svg className="arcade-actions__chevron" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      )}
      {waiting ? (
        <WaitingForHost />
      ) : (
        <button
          type="button"
          className={`btn babel-climb-btn ${canAdvance ? "" : "button-disabled"}`}
          disabled={!canAdvance}
          onClick={start}
          autoFocus
        >
          ▲ {label}
        </button>
      )}
    </div>
  );
}

/** Phones: on to the next antesala (back: the screen before) */
function ForwardButton({ label, onNext, onBack }: { label: string; onNext: () => void; onBack: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="arcade-actions">
      <button type="button" className="btn arcade-actions__back" onClick={onBack} aria-label={t("arcade.seeScore")}>
        <svg className="arcade-actions__chevron" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <button type="button" className="btn babel-climb-btn" onClick={onNext} autoFocus data-key-next>
        {label} ›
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
  /** Shown instead of the number (the streak: "3 → 4") */
  text?: string;
}

/** The rounds whose points were already counted (on screen once) */
const countedScores = new WeakSet<RoundOutcome>();

function ArcadeRoundScore({ last, onNext }: { last: RoundOutcome; onNext: () => void }) {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const p = last.points;
  const level = last.level;

  const lines = useMemo(() => {
    const ls: Line[] = [];
    const add = (l: Line) => l.value > 0 && ls.push(l);
    // (MODO LEXIO and the era's FICHA DE ORO on lines of their own)
    const lexio = p.lexio ?? 0;
    const gold = p.gold ?? 0;
    add({ key: "letters", kind: "line", label: t("arcade.rowLetters"), detail: t("arcade.rowLettersDetail", { n: last.wordsFound }), value: p.letters - lexio - gold });
    add({ key: "lexio", kind: "line", label: t("arcade.rowLexio"), detail: t("arcade.rowLexioDetail"), value: lexio });
    add({ key: "gold", kind: "line", label: t("arcade.rules.goldTile.name"), detail: t("arcade.rowGoldDetail"), value: gold });
    add({ key: "level", kind: "line", label: t("arcade.rowLevel"), detail: t("arcade.rowLevelDetail", { level, x: POINTS_PER_LEVEL }), value: p.level });
    add({ key: "challenges", kind: "line", label: t("arcade.rowChallenges"), detail: t("arcade.rowChallengesDetail", { n: last.mechanics, pct: Math.round(CHALLENGE_SHARE * 100) }), value: p.challenges });
    add({ key: "speed", kind: "line", label: t("arcade.rowSpeed"), detail: t("arcade.rowSpeedDetail", { s: last.secondsLeft, total: last.roundTime, pct: last.roundTime ? Math.round((100 * last.secondsLeft) / last.roundTime) : 0 }), value: p.speed });
    add({ key: "quality", kind: "line", label: t("arcade.rowQuality"), detail: t("arcade.rowQualityDetail", { pct: last.completionPct }), value: p.quality });
    add({ key: "threshold", kind: "line", label: t("arcade.rowThreshold"), detail: t("arcade.rowThresholdDetail"), value: p.threshold });
    ls.push({ key: "sub", kind: "sub", label: t("arcade.subtotal"), value: p.subtotal });
    if (p.racha !== 1) ls.push({ key: "mult", kind: "mult", label: t("arcade.multipliers"), detail: t("arcade.rachaDetail"), value: p.racha });
    ls.push({ key: "total", kind: "total", label: t("arcade.levelTotal", { level }), value: p.total });
    if (last.eraEnd) ls.push({ key: "era", kind: "line", label: t("arcade.rowEra", { era: last.eraEnd.era }), value: last.eraEnd.points });
    // The streak: how it moved and why, and how far the next step is
    const tier = nextRachaTier(last.streakAfter);
    const why = [
      t(`arcade.streakWhy.${last.streakWhy}`),
      ...(last.longWord ? [t("arcade.streakWhy.longWord")] : []),
      ...(tier ? [t("arcade.streakNext", { n: tier[0] - last.streakAfter, x: fmtRacha(tier[1]) })] : []),
    ].join(" · ");
    ls.push({
      key: "streak",
      kind: "mult",
      label: t("arcade.rowRacha"),
      detail: why,
      value: last.rachaAfter,
      text: `${last.streakBefore} → ${last.streakAfter}`,
    });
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
          {l.text ??
            (l.kind === "mult" ? (
              fmtRacha(l.value)
            ) : pending ? (
              fmtNum(l.value)
            ) : (
              <CountUp to={l.value} instant={skipped} signed={l.kind === "line"} />
            ))}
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

// ── A game's start: the welcome to INFINITO and era 1 ───────────────────

/** Before level 1's countdown: a welcome, what era 1 brings (big, one card
 *  per rule) and level 1 in one row, then EMPEZAR (rooms: the host's; the
 *  phones wait). Later eras show theirs on the previous era's end, so the
 *  countdown carries none. */
export function ArcadeIntro({ onStart, waiting = false }: { onStart: () => void; waiting?: boolean }) {
  const { t } = useTranslation();
  const level = useGameStore((s) => s.level);
  const gameTime = useGameStore((s) => s.gameTime);
  const randomWord = useGameStore((s) => s.randomWord);
  const mechanics = useGameStore((s) => s.gameMechanics);
  // (a room's phone: the host's word, how many letters it has)
  const isRoomPlayer = useGameStore((s) => s.players === "multi" && s.role === "player");
  const roomLetters = useArcadeStore((s) => s.roomLetters);
  const wordLength = isRoomPlayer ? roomLetters : randomWord ? randomWord.length : null;
  const era = eraOf(level);
  const { rules, effects } = useArcadeEraRules(level);
  const groupSize = useGroupSize();
  const challenges = activeMechanics(mechanics).length;
  const facts = [
    { key: "letters", label: t("babel.next.letters"), value: wordLength ? wordLength + (mechanics.fake ? 1 : 0) : "…" },
    { key: "goal", label: t("babel.next.goal"), value: `${arcadeObjectivePct(level, effects, groupGoalDelta(groupSize))} %` },
    { key: "time", label: t("babel.next.time"), value: `${gameTime + effects.extraSeconds} ${t("common.seconds")}` },
    ...(challenges ? [{ key: "challenges", label: t("babel.next.challenges"), value: challenges }] : []),
  ];
  const cards = (["good", "bad"] as const).flatMap((kind) =>
    rules[kind].map((id) => ({
      key: id,
      tone: kind,
      tile: kind === "good" ? "▲" : "▼",
      name: t(`arcade.rules.${id}.name`),
      desc: t(`arcade.rules.${id}.desc`),
    })),
  );
  // (desktop: in a box of their own, beside the welcome)
  const isMobile = useMobileLayout();
  const sections = (
    <>
          <WelcomeSection label={t("arcade.welcome.rules", { era })}>
            <WelcomeCards cards={cards} />
          </WelcomeSection>
          <WelcomeSection label={t("arcade.welcome.level")} className="is-level">
            <WelcomeFacts facts={facts} />
          </WelcomeSection>
    </>
  );
  return (
    <WaitingContext.Provider value={waiting}>
      <WelcomePair mode="arcade" side={sections}>
      <Shell
        ribbon={t("arcade.era", { era })}
        tone="yellow"
        pills={false}
        className="mode-welcome-screen"
        action={
          <WelcomeActions>
            <StartButton
              label={isInfiniteEra(era) ? t("arcade.startInfinite") : t("arcade.startEra", { era })}
              onAdvance={onStart}
              canAdvance
            />
          </WelcomeActions>
        }
      >
        <ModeWelcome mode="arcade" title={t("arcade.welcome.title")} sub={t("arcade.welcome.sub")}>
          {isMobile && sections}
        </ModeWelcome>
      </Shell>
      </WelcomePair>
    </WaitingContext.Provider>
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
  const lastLevelWords = useLastWords();
  const myName = useMyName();
  // Phones: two antesalas, what was played and then the next level
  const [tab, setTab] = useState<"summary" | "next">("summary");
  const action =
    isMobile && tab === "summary" ? (
      <ForwardButton label={t("arcade.tabNext", { level })} onNext={() => setTab("next")} onBack={onBack} />
    ) : (
      <StartButton
        label={t("arcade.startLevel", { level })}
        onAdvance={onAdvance}
        canAdvance={canAdvance}
        onBack={isMobile ? () => setTab("summary") : onBack}
      />
    );
  return (
    <Shell
      ribbon={
        isMobile && tab === "next"
          ? t("arcade.tabNext", { level })
          : last.points.quality >= 150
            ? t("arcade.levelPerfect", { level: last.level })
            : t("arcade.levelDone", { level: last.level })
      }
      tone={isMobile && tab === "next" ? "yellow" : "green"}
      action={action}
    >
      {/* (the era: its number in the ERA tile, its rules in their panel) */}
      <ArcadeEraStrip level={level} head={false} />
      {isMobile && tab === "next" ? (
        <div className="babel-v4-panels arcade-panels arcade-panels--next">
          <ArcadeNextPanel />
          <ArcadeRetosPanel />
          <ArcadeEraRulesPanel era={eraOf(level)} />
        </div>
      ) : isMobile ? (
        <>
          <ArcadeStats points={last.gained} />
          <div className="babel-v4-panels babel-v4-panels--floor arcade-panels">
            <div className="babel-v4-words">
              <WordListDisplay lastLevelWords={lastLevelWords} columns={3} playerName={myName} />
            </div>
          </div>
        </>
      ) : (
        // Desktop: the numbers, the words and the next level; down the whole
        // right side, the level's challenges and what its era brings (each
        // scrolls on its own when it has many)
        <div className="arcade-board">
          <div className="arcade-board__main">
            <ArcadeStats points={last.gained} />
            <div className="babel-v4-panels babel-v4-panels--floor arcade-panels arcade-panels--two">
              <div className="babel-v4-words">
                <WordListDisplay lastLevelWords={lastLevelWords} columns={3} playerName={myName} />
              </div>
              <ArcadeNextPanel />
            </div>
          </div>
          <aside className="arcade-board__side">
            <ArcadeRetosPanel />
            <ArcadeEraRulesPanel era={eraOf(level)} />
          </aside>
        </div>
      )}
    </Shell>
  );
}

// ── An era's end: what each of its levels gave, and the next level ───────

/** The lines of the era's breakdown: where each level's points came from */
const ERA_ROWS: { key: string; label: string; of: (s: RoundScore) => number }[] = [
  { key: "letters", label: "arcade.rowLetters", of: (s) => s.letters },
  { key: "level", label: "arcade.rowLevel", of: (s) => s.level },
  { key: "challenges", label: "arcade.rowChallenges", of: (s) => s.challenges },
  { key: "speed", label: "arcade.rowSpeed", of: (s) => s.speed },
  { key: "quality", label: "arcade.rowQuality", of: (s) => s.quality },
  { key: "threshold", label: "arcade.rowThreshold", of: (s) => s.threshold },
  { key: "racha", label: "arcade.rowRacha", of: (s) => s.total - s.subtotal },
];

/** A table: a column per level of the era (a repeated one too) and the
 *  era's sum; then the era's prize and its total */
function ArcadeEraBreakdown({ end }: { end: EraEnd }) {
  const { t } = useTranslation();
  // A level played again (a life spent, the RED) scores nothing: not a
  // column, a note under the table
  const rounds = end.rounds.filter((x) => x.passed);
  const repeated = end.rounds.filter((x) => !x.passed);
  const rows = ERA_ROWS.filter((r) => rounds.some((x) => r.of(x.score) !== 0));
  const sum = (of: (s: RoundScore) => number) => rounds.reduce((n, x) => n + of(x.score), 0);
  const roundsTotal = sum((s) => s.total);
  const eraTotal = roundsTotal + end.points;
  const signed = (n: number) => (n === 0 ? "–" : `${n > 0 ? "+" : ""}${fmtNum(n)}`);
  // What it gave back on top of the −2 s
  const back = end.seconds + ERA_END_SECONDS;
  const prize: { key: string; label: string; detail?: string; value: ReactNode }[] = [
    {
      key: "points",
      label: t("arcade.eraPointsRow"),
      detail: t("arcade.eraPointsDetail", { era: end.era }),
      value: `+${fmtNum(end.points)}`,
    },
    {
      key: "time",
      label: t("arcade.eraTimeRow"),
      detail:
        `${t("arcade.eraEndRowShort", { s: ERA_END_SECONDS })}` +
        (back > 0
          ? ` · ${t("arcade.eraBonusShort", { s: back, n: end.roundsAt90 })}${end.lifeUsed ? "" : ` · ${t("arcade.noLife")}`}`
          : ""),
      value: `${end.seconds > 0 ? "+" : end.seconds < 0 ? "−" : ""}${Math.abs(end.seconds)} ${t("common.seconds")}`,
    },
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
  ];
  return (
    <BabelPanel tone="yellow" label={t("arcade.eraBreakdown", { era: end.era })} className="arcade-era-breakdown">
      <table className="arcade-era-table" style={{ "--cols": rounds.length } as React.CSSProperties}>
        <thead>
          <tr>
            <th scope="col" />
            {rounds.map((x, i) => (
              <th
                key={`${x.level}-${i}`}
                scope="col"
                className={`${x.passed ? "" : "is-failed"} ${isThreshold(x.level) ? "is-threshold" : ""}`}
              >
                <span>
                  {t("arcade.colLevel", { level: x.level })}
                  {isThreshold(x.level) && " ★"}
                </span>
                <small>
                  {x.passed
                    ? x.isPerfect
                      ? t("arcade.eraRoundPerfect")
                      : `${x.completionPct} %`
                    : x.net
                      ? t("arcade.eraRoundNet")
                      : t("arcade.eraRoundLife")}
                </small>
              </th>
            ))}
            <th scope="col" className="is-era">
              <span>{t("arcade.colEra")}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <th scope="row">{t(r.label)}</th>
              {rounds.map((x, i) => (
                <td key={i} className={x.passed ? "" : "is-failed"}>
                  {r.key === "racha" && r.of(x.score) !== 0 ? (
                    <>
                      <small>{fmtRacha(x.score.racha)}</small> {signed(r.of(x.score))}
                    </>
                  ) : (
                    signed(r.of(x.score))
                  )}
                </td>
              ))}
              <td className="is-era">{signed(sum(r.of))}</td>
            </tr>
          ))}
          <tr className="is-total">
            <th scope="row">{t("arcade.colTotal")}</th>
            {rounds.map((x, i) => (
              <td key={i} className={x.passed ? "" : "is-failed"}>
                {fmtNum(x.score.total)}
              </td>
            ))}
            <td className="is-era">{fmtNum(roundsTotal)}</td>
          </tr>
        </tbody>
      </table>
      {repeated.length > 0 && (
        <p className="arcade-era-table__note">
          {repeated
            .map((x) =>
              t("arcade.eraRepeatedNote", {
                level: x.level,
                why: x.net ? t("arcade.eraRoundNet") : t("arcade.eraRoundLife"),
              }),
            )
            .join(" · ")}
        </p>
      )}
      <ul className="babel-summary__rows arcade-era-prize">
        {prize.map((r) => (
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
  );
}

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
  const isMobile = useMobileLayout();
  const level = useGameStore((s) => s.level);
  // Phones: two antesalas, the era that ended and then the next level
  const [tab, setTab] = useState<"era" | "next">("era");
  const end = last.eraEnd!;
  const next = end.era + 1;
  const eraTotal = end.rounds.reduce((n, x) => n + x.score.total, 0) + end.points;
  const action =
    isMobile && tab === "era" ? (
      <ForwardButton label={t("arcade.tabNext", { level })} onNext={() => setTab("next")} onBack={onBack} />
    ) : (
      <StartButton
        label={isInfiniteEra(next) && !isInfiniteEra(end.era) ? t("arcade.startInfinite") : t("arcade.startEra", { era: next })}
        onAdvance={onAdvance}
        canAdvance={canAdvance}
        onBack={isMobile ? () => setTab("era") : onBack}
      />
    );
  const lastLevelWords = useLastWords();
  const myName = useMyName();
  const sideNext = (
    <>
      <ArcadeEraRulesPanel era={next} />
      <ArcadeRetosPanel />
    </>
  );
  return (
    <Shell
      ribbon={isMobile && tab === "next" ? t("arcade.tabNext", { level }) : t("arcade.eraDone", { era: end.era })}
      tone={isMobile && tab === "next" ? "yellow" : "green"}
      action={action}
    >
      <ArcadeEraStrip level={last.level} mark="done" head={false} />
      {isMobile && tab === "next" ? (
        <div className="babel-v4-panels arcade-panels arcade-panels--next">
          <ArcadeNextPanel />
          {sideNext}
        </div>
      ) : isMobile ? (
        <>
          <ArcadeStats points={eraTotal} pointsLabel={t("arcade.statEraPoints")} />
          <div className="babel-v4-panels babel-v4-panels--floor arcade-panels">
            <div className="babel-v4-words">
              <WordListDisplay lastLevelWords={lastLevelWords} columns={3} playerName={myName} />
            </div>
          </div>
        </>
      ) : (
        // Desktop, like a level's summary: the era's numbers, the last words
        // and the next level; down the right side, the next era's rules and
        // the level's challenges (what it gave had its own screen before)
        <div className="arcade-board">
          <div className="arcade-board__main">
            <ArcadeStats points={eraTotal} pointsLabel={t("arcade.statEraPoints")} />
            <div className="babel-v4-panels babel-v4-panels--floor arcade-panels arcade-panels--two">
              <div className="babel-v4-words">
                <WordListDisplay lastLevelWords={lastLevelWords} columns={3} playerName={myName} />
              </div>
              <ArcadeNextPanel />
            </div>
          </div>
          <aside className="arcade-board__side">{sideNext}</aside>
        </div>
      )}
    </Shell>
  );
}

/** An era's end, first: what the whole era gave, level by level, alone */
function ArcadeEraScore({ last, onNext, onBack }: { last: RoundOutcome; onNext: () => void; onBack: () => void }) {
  const { t } = useTranslation();
  useEffect(() => sfx("era"), []);
  const end = last.eraEnd!;
  const action = (
    <div className="arcade-actions">
      <button type="button" className="btn arcade-actions__back" onClick={onBack} aria-label={t("arcade.seeScore")}>
        <svg className="arcade-actions__chevron" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <button type="button" className="btn babel-climb-btn" onClick={onNext} autoFocus>
        {t("arcade.seeSummary")} ›
      </button>
    </div>
  );
  return (
    <Shell className="arcade-screen--era-score" ribbon={t("arcade.eraDone", { era: end.era })} action={action}>
      <ArcadeEraStrip level={last.level} mark="done" head={false} />
      <div className="arcade-era-score">
        <ArcadeEraBreakdown end={end} />
      </div>
    </Shell>
  );
}

// ── A life spent (or the era's RED): the same level again ───────────────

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
  const lastLevelWords = useLastWords();
  const myName = useMyName();
  const lives = useArcadeStore((s) => s.run.lives);
  const waiting = useContext(WaitingContext);
  const missed = lastLevelWords.filter((w) => !w.guessed);
  // RED: no life spent, the streak stays
  const net = last.netUsed;
  // What it costs (▼) or spares (▲), a line each
  const costs: { good: boolean; text: string }[] = net
    ? [
        { good: true, text: t("arcade.netCostLife") },
        { good: true, text: t("arcade.netCostRacha") },
        { good: false, text: t("arcade.lifeCostPoints") },
      ]
    : [
        {
          good: false,
          text: lives === 0 ? t("arcade.lifeCostNone") : t("arcade.lifeCostSome", { count: lives }),
        },
        { good: false, text: t("arcade.lifeCostRacha") },
        { good: false, text: t("arcade.lifeCostPoints") },
      ];
  const action = waiting ? (
    <div className="arcade-actions">
      <WaitingForHost />
    </div>
  ) : (
    <div className="arcade-actions">
      <button
        type="button"
        className={`btn babel-climb-btn arcade-repeat-btn ${canAdvance ? "" : "button-disabled"}`}
        disabled={!canAdvance}
        onClick={onAdvance}
        autoFocus
      >
        <svg className="arcade-repeat-btn__icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />
          <path d="M18.5 3v4.5H14" />
        </svg>
        {t("arcade.repeatLevel", { level: last.level })}
      </button>
    </div>
  );
  return (
    <Shell
      ribbon={net ? t("arcade.netTitle") : t("arcade.lifeTitle")}
      tone={net ? "green" : "pink"}
      action={action}
      className={`arcade-screen--life ${net ? "arcade-screen--net" : ""}`}
    >
      {/* (the era's rules are on the level's own screens: only its levels) */}
      <ArcadeEraStrip level={last.level} mark="repeat" head={false} />
      <div className="arcade-life">
        <span className={`arcade-life__tile ${net ? "arcade-life__tile--net" : ""}`} aria-hidden="true">
          {net ? <NetIcon /> : <HeartIcon />}
        </span>
        <div className="arcade-life__text">
          <p>{net ? t("arcade.netText", { level: last.level }) : t("arcade.lifeText", { level: last.level })}</p>
          <ul className="arcade-life__costs">
            {costs.map((c) => (
              <li key={c.text} className={c.good ? "is-good" : "is-bad"}>
                <span aria-hidden="true">{c.good ? "▲" : "▼"}</span>
                {c.text}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="stat-grid babel-v4-stats arcade-life__stats">
        <StatBox accent="yellow" label={t("arcade.statPoints")} value={last.letterPoints} size="sm" />
        <StatBox accent="cyan" label={t("arcade.statGoal")} value={last.goalPoints} size="sm" />
        <StatBox accent="pink" label={t("arcade.statMissingPts")} value={Math.max(0, last.goalPoints - last.letterPoints)} size="sm" />
        <StatBox accent="green" label={t("arcade.statLives")} value={lives} size="sm" icon={<HeartIcon />} />
      </div>
      {/* Every word of the board, the ones not found in grey (as always) */}
      <div className="babel-v4-words arcade-life__words">
        <WordListDisplay
          lastLevelWords={lastLevelWords}
          columns={3}
          title={t("arcade.missed", { n: missed.length })}
          playerName={myName}
        />
      </div>
    </Shell>
  );
}

/** The era's RED: a net hanging from its rope, thick strokes like the
 *  game's icons */
function NetIcon() {
  return (
    <svg className="arcade-net-icon" viewBox="0 3 32 22" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      <defs>
        <clipPath id="arcade-net-clip">
          <path d="M3 9Q16 33 29 9Z" />
        </clipPath>
      </defs>
      <g clipPath="url(#arcade-net-clip)" strokeWidth="2">
        <path d="M-6 6l20 26M1 6l20 26M8 6l20 26M15 6l20 26" />
        <path d="M38 6L18 32M31 6L11 32M24 6L4 32M17 6L-3 32" />
      </g>
      <path d="M3 9Q16 33 29 9" strokeWidth="3" />
      <path d="M1.5 9h29" strokeWidth="3" />
    </svg>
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
