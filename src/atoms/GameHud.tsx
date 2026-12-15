import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import Word from "../types/Word";
import Difficulty from "../types/Difficulty";
import DifficultyTag from "./DifficultyTag";
import BackHomeButton from "./BackHomeButton";
import RoundTimer from "./RoundTimer";
import useMobileLayout from "../hooks/useMobileLayout";
import useRootClass from "../hooks/useRootClass";
import { useNavigate } from "react-router-dom";
import { requestExit } from "../utils/leaveToHome";
import { useActiveMode } from "../modes";
import useGameStore from "../store/useGameStore";
import type { BabelFloorState } from "../modes/babel/useBabelFloor";
import useArcadeStore from "../store/useArcadeStore";
import useBabelStore from "../store/useBabelStore";
import { BabelDots, CrownIcon } from "./BabelTower";
import { BabelCardsModal, Coin, HeartIcon } from "./BabelFloorBar";
import { ERA_SIZE } from "../modes/arcade/eras";
import { fmtRacha } from "../modes/arcade/scoring";
import type { EraRules } from "../modes/arcade/eraRules";
import EraRuleChips from "./EraRuleChips";

interface GameHudProps {
  /** The round is ending with its sign: the clock stays where it was */
  clockStopped?: boolean;
  words: Word[];
  correctWordsPoints: () => number;
  goalPoints: number;
  level: number;
  gameDifficulty: Difficulty;
  timeLeft: number;
  percentage: number;
  startedAt: number;
  durationMs: number;
  RUNNING_OUT_OF_TIME_PERCENTAGE: number;
  SHOW_LETTERS_PERCENTAGE: number;
  /** The board has challenges that show later: a mark on the clock there */
  revealMark?: boolean;
  /** Right end of the bar (the sound button on desktop) */
  trailing?: ReactNode;
  /** BABEL floor: floor of 10, lives and coins, the boss's life */
  babel?: BabelFloorState;
  /** INFINITO arcade: lives, streak and where in the era the level is */
  arcade?: ArcadeHudInfo;
}

export interface ArcadeHudInfo {
  lives: number;
  racha: number;
  era: number;
  /** 1–3 (3: the era's threshold) */
  levelInEra: number;
  infiniteEra: boolean;
  /** The era's rules (▲ for, ▼ against; the name on hover) */
  rules?: EraRules;
  /** Levels in a row on time (the streak) */
  streak?: number;
  /** The streak's mark on the clock: still to reach, reached on time, gone */
  streakMark?: "pending" | "hit" | "missed";
  /** The streak just went up in the round (a moment on the clock) */
  streakFx?: { id: number; kind: "onTime" | "longWord" } | null;
}

/**
 * Bar above the board: back + level | round clock | points + words.
 * Takes the logo's place while playing.
 */
export default function GameHud({
  words,
  correctWordsPoints,
  goalPoints,
  level,
  gameDifficulty,
  timeLeft,
  percentage,
  startedAt,
  durationMs,
  RUNNING_OUT_OF_TIME_PERCENTAGE,
  SHOW_LETTERS_PERCENTAGE,
  revealMark = false,
  trailing,
  babel,
  arcade,
  clockStopped,
}: GameHudProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  // Phones: no back button in the bar (more room for the level card); the
  // clock does its job when tapped
  const isMobile = useMobileLayout();
  // BABEL: Congelar stops the clock for a while
  const frozenUntil = useBabelStore((s) => s.frozenUntil);
  // INFINITO: MODO LEXIO's sign crossing the screen (the clock stops)
  const lexioPause = useArcadeStore((s) => (arcade ? s.lexioPause : null));
  const lexioPaused = !!lexioPause && Date.now() < lexioPause.until;
  const guessedCount = words.filter((w) => w.guessed).length;
  const points = correctWordsPoints();
  const mode = useActiveMode();
  const isDaily = mode.id === "daily" || gameDifficulty === "daily";
  const goalReached = !isDaily && points >= goalPoints;
  const allFound = words.length > 0 && guessedCount === words.length;

  // Round won: the page background warms up (see html.is-round-won) and
  // stays so until the round ends
  useEffect(() => {
    const html = document.documentElement;
    html.classList.toggle("is-round-won", goalReached || allFound);
    return () => html.classList.remove("is-round-won");
  }, [goalReached, allFound]);

  // The moment the round is won (goal reached / every word found): a short
  // celebration over the board
  const [burst, setBurst] = useState<"goal" | "all" | "time" | null>(null);
  // (desktop: the challenges' chips hide while it shows, body.round-burst-on)
  useRootClass("round-burst-on", !!burst);
  const prev = useRef({ goalReached, allFound });
  useEffect(() => {
    const was = prev.current;
    prev.current = { goalReached, allFound };
    const next =
      allFound && !was.allFound
        ? "all"
        : goalReached && !was.goalReached
          ? "goal"
          : null;
    if (!next) return;
    setBurst(next);
    const id = setTimeout(() => setBurst(null), 2400);
    return () => clearTimeout(id);
  }, [goalReached, allFound]);

  // INFINITO arcade: the long word found while the goal's ribbon is up goes
  // in the ribbon (the clock's moment would be under it)
  const longWordAt = useRef(0);
  useEffect(() => {
    if (arcade?.streakFx?.kind === "longWord") longWordAt.current = Date.now();
  }, [arcade?.streakFx]);
  const longWordInBurst =
    burst !== null && burst !== "time" && Date.now() - longWordAt.current < 2400;

  // Time's up without finishing the board: "¡se acabó!" until the next
  // screen comes
  // (BABEL, Prórroga: the clock at 0 gets its seconds, it isn't the end)
  const timeUp = timeLeft <= 0 && !allFound && !babel?.status.calmReady;
  useEffect(() => {
    if (timeUp) setBurst("time");
  }, [timeUp]);

  // Last seconds: the edges of the screen glow red and beat with the clock
  // (harder in the last 3), so it can't be missed while looking at the
  // letters
  const secondsLeft = Math.max(0, Math.ceil(timeLeft / 1000));
  const frozenNow = !!babel && Date.now() < frozenUntil;
  const alarm =
    !allFound && !frozenNow && !lexioPaused && !clockStopped && secondsLeft > 0 && secondsLeft <= 10
      ? secondsLeft <= 3
        ? "last"
        : "soon"
      : null;

  return (
    <div className="game-hud">
      {alarm && (
        <div
          className={`time-alarm time-alarm--${alarm}`}
          key={secondsLeft}
          aria-hidden="true"
        />
      )}
      <div className="game-hud__side game-hud__side--start">
        {!isMobile && <BackHomeButton className="back-control--hud" />}
        {babel ? (
          <BabelLevelCard babel={babel} goal={goalReached || allFound} />
        ) : (
          <div
            className={`game-hud__card game-hud__card--level ${goalReached || allFound ? "is-goal" : ""} ${level >= 100 ? "is-wide-level" : ""} ${arcade ? "arcade-level" : ""}`}
          >
            {arcade && (
              <span className="babel-badge babel-badge--start" title={t("arcade.statLives")}>
                <HeartIcon />
                {arcade.lives}
              </span>
            )}
            {!isDaily && (
              <div className="game-hud__stat">
                <span className="game-hud__label">
                  {t("common.level").toUpperCase()}
                </span>
                <span className="game-hud__value">{level}</span>
              </div>
            )}
            <DifficultyTag gameDifficulty={gameDifficulty} />
            {arcade && (
              <span
                className="arcade-level__era"
                aria-label={`${arcade.infiniteEra ? t("arcade.eraInfinite", { era: arcade.era }) : t("arcade.era", { era: arcade.era })} · ${t("arcade.level", { n: arcade.levelInEra })}`}
              >
                <span className="arcade-level__era-name">
                  {t("arcade.era", { era: arcade.era })}
                  {arcade.rules && <EraRuleChips rules={arcade.rules} icons />}
                </span>
                <span className="babel-dots" aria-hidden="true">
                  {Array.from({ length: ERA_SIZE }, (_, k) => k + 1).map((i) => (
                    <span
                      key={i}
                      className={
                        i < arcade.levelInEra
                          ? "is-done"
                          : i === arcade.levelInEra
                            ? "is-now"
                            : i === ERA_SIZE
                              ? "is-boss"
                              : ""
                      }
                    />
                  ))}
                </span>
              </span>
            )}
          </div>
        )}
      </div>

      <RoundTimer
        frozen={!!babel && Date.now() < frozenUntil}
        stopped={allFound || lexioPaused || !!clockStopped}
        hideSeconds={!!babel?.hideClock}
        timeLeft={timeLeft}
        percentage={percentage}
        startedAt={startedAt}
        durationMs={durationMs}
        RUNNING_OUT_OF_TIME_PERCENTAGE={RUNNING_OUT_OF_TIME_PERCENTAGE}
        SHOW_LETTERS_PERCENTAGE={SHOW_LETTERS_PERCENTAGE}
        // When the challenges' letters show (it was the streak's mark,
        // which nobody read as such)
        mark={
          revealMark && SHOW_LETTERS_PERCENTAGE > 0 && SHOW_LETTERS_PERCENTAGE < 100
            ? {
                pct: SHOW_LETTERS_PERCENTAGE,
                state: percentage > SHOW_LETTERS_PERCENTAGE ? "pending" : "missed",
              }
            : undefined
        }
        toast={
          arcade?.streakFx && !longWordInBurst
            ? {
                id: arcade.streakFx.id,
                text: t(arcade.streakFx.kind === "onTime" ? "arcade.onTime" : "arcade.longWord"),
              }
            : undefined
        }
        onClick={isMobile ? () => requestExit(navigate) : undefined}
        clickLabel={t("game.backHome")}
      />

      {burst && (
        <div
          className={`round-burst round-burst--${burst}`}
          role="status"
          key={burst}
        >
          <span className="round-burst__ribbon">
            {burst === "all"
              ? t("game.allWordsFound")
              : burst === "time"
                ? t("game.timeUp")
                : t("game.goalReached")}
          </span>
          {/* INFINITO arcade: the goal on time, the streak goes up */}
          {burst !== "time" && arcade?.streakMark === "hit" && (
            <span className="round-burst__sub">{t("arcade.onTime")}</span>
          )}
          {longWordInBurst && <span className="round-burst__sub">{t("arcade.longWord")}</span>}
          {/* (sparks only for the good news) */}
          {(burst === "time" ? [] : Array.from({ length: 10 })).map((_, i) => (
            <span
              key={i}
              className="round-burst__spark"
              style={{ "--i": i } as React.CSSProperties}
              aria-hidden="true"
            />
          ))}
        </div>
      )}

      <div className="game-hud__side game-hud__side--end">
        {babel?.isBoss ? (
          <BabelBossLife babel={babel} />
        ) : (
          <div
            className={`game-hud__card game-hud__card--score ${goalReached ? "is-goal" : ""} ${allFound ? "is-perfect" : ""} ${burst ? "is-popping" : ""}`}
            data-fx-target={babel ? "points" : undefined}
          >
            <div className="game-hud__stat">
              <span className="game-hud__label">
                {isDaily
                  ? t("game.dailyTargetScore").toUpperCase()
                  : t("game.targetScore").toUpperCase()}
              </span>
              <span className="game-hud__value">
                {points}
                {!isDaily && <small>/{goalPoints}</small>}
              </span>
            </div>
            {babel && <BabelCoinsBadge />}
            {arcade && !!arcade.streak && (
              <span className="babel-badge babel-badge--end arcade-racha-badge" title={t("arcade.statRacha")}>
                <b>{arcade.streak}</b>
                {arcade.racha > 1 && <small>{fmtRacha(arcade.racha)}</small>}
              </span>
            )}
            {!isDaily && (
              <div className="game-hud__stat">
                <span className="game-hud__label">
                  {t("game.foundWords").toUpperCase()}
                </span>
                <span className="game-hud__value game-hud__value--words">
                  {guessedCount}
                  <small>/{words.length}</small>
                </span>
              </div>
            )}
          </div>
        )}
        {trailing}
      </div>
    </div>
  );
}

/** BABEL: floor of 10 with its dots, the lives on a badge; on phones it
 *  opens your cards */
function BabelLevelCard({
  babel,
  goal,
}: {
  babel: BabelFloorState;
  goal: boolean;
}) {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const floor = useBabelStore((s) => s.floor);
  const bonusFloor = useBabelStore((s) => s.bonusFloor);
  // An elite floor (crossroads): pink, its name on the label
  const elite = useBabelStore((s) => s.elite);
  const lives = useBabelStore((s) => s.lives);
  const gameDifficulty = useBabelDifficulty();
  const [open, setOpen] = useState(false);
  const Tag = isMobile ? "button" : "div";
  return (
    <>
      <Tag
        type={isMobile ? "button" : undefined}
        className={`game-hud__card game-hud__card--level babel-level ${goal ? "is-goal" : ""} ${babel.isBoss ? "is-boss" : ""}`}
        onClick={isMobile ? () => setOpen(true) : undefined}
        onMouseDown={isMobile ? (e) => e.preventDefault() : undefined}
        aria-label={
          isMobile
            ? `${t("babel.floorOf", { floor })} · ${t("babel.yourCards")}`
            : undefined
        }
      >
        <span
          className="babel-badge babel-badge--start"
          title={t("babel.lives")}
        >
          <HeartIcon />
          {lives}
        </span>
        <div className="game-hud__stat">
          {babel.isBoss ? (
            <span className="game-hud__value babel-level__boss">
              <CrownIcon /> {t("babel.boss")}
            </span>
          ) : (
            <span
              className={`babel-level__floor ${elite ? "is-elite" : ""}`}
              title={elite ? t("babel.path.eliteTag") : undefined}
            >
              <span className="game-hud__label">
                {elite ? t("babel.path.eliteTag") : t("babel.floor")}
              </span>
              <span className="game-hud__value">
                {bonusFloor ? (
                  t("babel.bonusFloorShort")
                ) : (
                  <>
                    {floor}
                    <small>/10</small>
                  </>
                )}
              </span>
            </span>
          )}
          <BabelDots floor={floor} elite={elite} />
        </div>
        {!isMobile && <DifficultyTag gameDifficulty={gameDifficulty} />}
      </Tag>
      {isMobile && (
        <BabelCardsModal open={open} onClose={() => setOpen(false)} />
      )}
    </>
  );
}

const useBabelDifficulty = () => useGameStore((s) => s.gameDifficulty);

/** BABEL: coins on a badge over the score card */
function BabelCoinsBadge() {
  const { t } = useTranslation();
  // With what the words have given on this floor (Bolsillo, Cosecha)
  const coins = useBabelStore((s) => s.coins + s.liveCoins);
  return (
    <span className="babel-badge babel-badge--end" title={t("babel.coins")} data-fx-target="coins">
      <Coin />
      {coins}
    </span>
  );
}

/** Boss floor: its life in three pieces, one per phase (the one it is in
 *  glows; at the end of each one the boss gets harder) */
function BabelBossLife({ babel }: { babel: BabelFloorState }) {
  const { t } = useTranslation();
  const pct = babel.bossLifePct;
  const pieces: [number, number][] = [
    [66, 100],
    [33, 66],
    [0, 33],
  ];
  return (
    <div className="game-hud__card game-hud__card--score babel-boss-life" data-fx-target="points">
      <BabelCoinsBadge />
      <span className="babel-boss-life__head">
        <span className="game-hud__label babel-boss-life__label">
          {t("babel.bossLife")}
        </span>
        <span className="babel-boss-life__pct">{pct} %</span>
      </span>
      <span
        className="babel-boss-life__bar"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label={t("babel.bossLife")}
      >
        {pieces.map(([lo, hi], i) => (
          <span
            key={lo}
            className={`babel-boss-life__piece ${babel.bossPhase === i ? "is-now" : ""}`}
            title={t("babel.bossPhase", { n: i + 1 })}
          >
            <span
              style={{
                width: `${Math.max(0, Math.min(100, ((pct - lo) / (hi - lo)) * 100))}%`,
              }}
            />
          </span>
        ))}
      </span>
    </div>
  );
}
