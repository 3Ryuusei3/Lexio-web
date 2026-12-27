/**
 * INFINITO arcade between rounds, like BABEL between floors: first where
 * the round's points come from (ArcadeLevelScore), then the antesala (the
 * era, the numbers, the last words, the next level and its challenges).
 * An era's last level goes straight to what the whole era gave
 * (ArcadeEraBreakdown) and what the next one brings; a life spent, or the era's RED, shows its own
 * screen. The lobby (GameLobby) keeps preparing the next round meanwhile.
 */
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import BabelScroll from "../../atoms/BabelScroll";
import StatBox from "../../atoms/StatBox";
import WordListDisplay from "../../atoms/WordListDisplay";
import { HeartIcon } from "../../atoms/BabelFloorBar";
import BabelPanelActions from "../babel/BabelPanelActions";
import MechanicsModal from "../../atoms/MechanicsModal";
import useArcadeStore from "../../store/useArcadeStore";
import useGameStore from "../../store/useGameStore";
import useMobileLayout from "../../hooks/useMobileLayout";
import useArcadeEraRules from "../../hooks/useArcadeEraRules";
import { activeMechanics, arcadeObjectivePct, arcadeRoundTime } from "../../modes/arcade";
import { BASE_RULE, ruleParams, type EraRuleId } from "../../modes/arcade/eraRules";
import { groupGoalDelta, useGroupSize } from "../../modes/groupGoal";
import { ModeWelcome, WelcomeCards, WelcomeFacts, WelcomeActions, WelcomePair, WelcomeSection } from "../ModeWelcome";
import useLastWordsWithNames from "../../hooks/useLastWordsWithNames";
import { sfx } from "../../utils/sfx";
import ArcadeEraBreakdown from "./ArcadeEraBreakdown";
import ArcadeMap from "./ArcadeMap";
import EraRuleArt from "./EraRuleArt";
import JourneyStart from "./JourneyStart";
import LevelCrossing from "./LevelCrossing";
import { crossed } from "./crossed";
import ArcadeLevelScore from "./ArcadeLevelScore";
import ArcadeRoundScoreLines from "./ArcadeRoundScoreLines";
import { afterFanfare } from "../../hooks/useTallySound";
import { eraOf } from "../../modes/arcade/eras";
import type { RoundOutcome } from "../../modes/arcade/run";
import {
  ArcadeEraRulesPanel,
  ArcadeNextPanel,
  ArcadeRetosPanel,
  ArcadeStats,
  ArcadeTopPills,
  markNewChallengeSeen,
  usePendingNewChallenge,
  ArcadeDifficultyOnly,
  ArcadeModeLine,
} from "./ArcadeParts";
import Chevron from "../../atoms/Chevron";

/** An era's end opens with its table, not with its last level's points: that
 *  screen is archived (ArcadeRoundScoreLines), `true` brings it back */
const LEVEL_SCORE_AT_ERA_END: boolean = false;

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
  const [step, setStep] = useState<Step>(
    last?.repeat ? "life" : last?.eraEnd && !LEVEL_SCORE_AT_ERA_END ? "eraScore" : "score",
  );
  if (!last) return null;
  if (step === "life") return <ArcadeLifeUsed last={last} onAdvance={onAdvance} canAdvance={canAdvance} />;
  if (step === "score")
    return last.eraEnd ? (
      <ArcadeRoundScoreLines last={last} onNext={() => setStep("eraScore")} />
    ) : (
      <ArcadeLevelScore last={last} onNext={() => setStep("summary")} />
    );
  // An era's end: what it gave, alone; then the summary with what comes
  if (step === "eraScore")
    return (
      <ArcadeEraScore
        last={last}
        onNext={() => setStep("era")}
        onBack={LEVEL_SCORE_AT_ERA_END ? () => setStep("score") : undefined}
      />
    );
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
  map,
  children,
}: {
  ribbon: ReactNode;
  tone?: "green" | "pink" | "yellow";
  className?: string;
  action: ReactNode;
  onClick?: () => void;
  /** Lives on top (the end screen: just the difficulty) */
  pills?: boolean;
  /** The levels' map, on top (it stays put: only what is under it scrolls) */
  map?: ReactNode;
  children: ReactNode;
}) {
  const isMobile = useMobileLayout();
  return (
    <>
      <div
        className={`game__container babel-screen babel-screen--v4 babel-screen--floor arcade-screen ${className}`}
        onClick={onClick}
      >
        {map}
        <BabelPanelActions />
        {pills ? <ArcadeTopPills /> : isMobile ? <ArcadeModeLine /> : <ArcadeDifficultyOnly />}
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
        <Chevron className="arcade-actions__chevron" back width={3.5} />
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
        <Chevron className="arcade-actions__chevron" back width={3.5} />
      </button>
      <button type="button" className="btn babel-climb-btn" onClick={onNext} autoFocus data-key-next>
        {label} ›
      </button>
    </div>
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
    { key: "time", label: t("babel.next.time"), value: `${arcadeRoundTime(level, gameTime, effects, groupSize)} ${t("common.seconds")}` },
    ...(challenges ? [{ key: "challenges", label: t("babel.next.challenges"), value: challenges }] : []),
  ];
  // (each with its drawing, as in the later eras. Era 1 has no rules: what it
  // brings is PISTAS RÁPIDAS's hints, so its drawing; the golden word isn't
  // the era's, every level has it: not told here)
  const art = (id: EraRuleId, i: number) => <EraRuleArt id={id} delay={0.6 + i * 0.7} tight={id === BASE_RULE} />;
  const cards = (["good", "bad"] as const)
    .flatMap((kind) => rules[kind].map((id) => ({ id, kind })))
    .map(({ id, kind }, i) => ({
      key: id as string,
      tone: kind,
      art: art(id, i),
      name: t(`arcade.rules.${id}.name`),
      desc: t(`arcade.rules.${id}.desc`, ruleParams(groupSize)),
    }));
  if (cards.length === 0)
    cards.push({
      key: "hints",
      tone: "good",
      art: art(BASE_RULE, 0),
      name: t("arcade.welcome.hintsName"),
      desc: t("arcade.welcome.hintsDesc", ruleParams(groupSize)),
    });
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
      {level === 1 && <JourneyStart />}
      <WelcomePair mode="arcade" side={sections}>
      <Shell
        ribbon={t("arcade.era", { era })}
        tone="yellow"
        pills={false}
        className="mode-welcome-screen"
        action={
          <WelcomeActions>
            <StartButton
              label={t("arcade.startEra", { era })}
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
      map={<ArcadeMap level={level} />}
      action={action}
    >
      <WayToNext last={last} />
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

// ── An era's end: what it gave (./ArcadeEraBreakdown), and the next level ─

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
        label={t("arcade.startEra", { era: next })}
        onAdvance={onAdvance}
        canAdvance={canAdvance}
        onBack={isMobile ? () => setTab("era") : onBack}
      />
    );
  const lastLevelWords = useLastWords();
  const myName = useMyName();
  const sideNext = (
    <>
      <ArcadeRetosPanel />
      <ArcadeEraRulesPanel era={next} />
    </>
  );
  return (
    <Shell
      ribbon={isMobile && tab === "next" ? t("arcade.tabNext", { level }) : t("arcade.eraDone", { era: end.era })}
      tone={isMobile && tab === "next" ? "yellow" : "green"}
      map={<ArcadeMap level={last.level + 1} />}
      action={action}
    >
      <WayToNext last={last} />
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
        // and the next level; down the right side, the level's challenges
        // (always on top) and the next era's rules (what it gave had its own screen before)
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

/** The walk to the next level, the first time (not on coming back here) */
function WayToNext({ last }: { last: RoundOutcome }) {
  const [crossing, setCrossing] = useState(() => !crossed.has(last));
  useEffect(() => {
    crossed.add(last);
  }, [last]);
  return crossing && <LevelCrossing level={last.level + 1} onDone={() => setCrossing(false)} />;
}

/** The era ends whose sound was already heard */
const heardEras = new WeakSet<RoundOutcome>();

/** An era's end, first: what the whole era gave, level by level, alone */
function ArcadeEraScore({ last, onNext, onBack }: { last: RoundOutcome; onNext: () => void; onBack?: () => void }) {
  const { t } = useTranslation();
  // (once the level's fanfare has passed; not again when coming back)
  useEffect(() => {
    if (heardEras.has(last)) return;
    return afterFanfare(300, () => {
      heardEras.add(last);
      sfx("era");
    });
  }, [last]);
  const end = last.eraEnd!;
  const action = (
    <div className="arcade-actions">
      {onBack && (
        <button type="button" className="btn arcade-actions__back" onClick={onBack} aria-label={t("arcade.seeScore")}>
          <Chevron className="arcade-actions__chevron" back width={3.5} />
        </button>
      )}
      <button type="button" className="btn babel-climb-btn" onClick={onNext} autoFocus>
        {t("arcade.seeSummary")} ›
      </button>
    </div>
  );
  return (
    <Shell
      className="arcade-screen--era-score"
      ribbon={t("arcade.eraDone", { era: end.era })}
      map={<ArcadeMap level={last.level} mark="done" />}
      action={action}
    >
      <div className="arcade-era-score">
        <ArcadeEraBreakdown end={end} score={last.scoreAfter} />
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
  // RED: no life spent
  const net = last.netUsed;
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
      map={<ArcadeMap level={last.level} mark="repeat" />}
      action={action}
      className={`arcade-screen--life ${net ? "arcade-screen--net" : ""}`}
    >
      <div className="arcade-life">
        <span className={`arcade-life__tile ${net ? "arcade-life__tile--net" : ""}`} aria-hidden="true">
          {net ? <NetIcon /> : <HeartIcon />}
        </span>
        <div className="arcade-life__text">
          <p>{net ? t("arcade.netText", { level: last.level }) : t("arcade.lifeText", { level: last.level })}</p>
        </div>
      </div>
      {/* The numbers 2×2, the board's words beside them */}
      <div className="arcade-life__body">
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
