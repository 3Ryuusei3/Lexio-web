/**
 * INFINITO arcade between rounds, in BABEL's order: first all of the level
 * played in one screen (where its points come from, ArcadeLevelScore, and
 * its words), then the walk to the next one (LevelCrossing) and, once there,
 * only what comes: the level, its challenges and its era's rules. The walk
 * used to come back to the level left behind (asked for by the user).
 * An era's last level goes straight to what the whole era gave
 * (ArcadeEraScore); a life spent, or the era's RED, shows its own
 * screen. The lobby (GameLobby) keeps preparing the next round meanwhile.
 */
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import BabelScroll from "../../atoms/BabelScroll";
import LifeUsed from "../../atoms/LifeUsed";
import RepeatIcon from "../../atoms/RepeatIcon";
import PointsExtras, { PointsBar, type PointsExtra } from "../../atoms/PointsExtras";
import PointsWords from "../../atoms/PointsWords";
import { levelExtras, type LevelExtra } from "../../modes/arcade/wordScores";
import BabelPanelActions from "../babel/BabelPanelActions";
import useArcadeStore from "../../store/useArcadeStore";
import useGameStore from "../../store/useGameStore";
import useMobileLayout from "../../hooks/useMobileLayout";
import useArcadeEraRules from "../../hooks/useArcadeEraRules";
import { activeMechanics, arcadeObjectivePct, arcadeRoundTime } from "../../modes/arcade";
import { BASE_RULE, ruleParams, type EraRuleId } from "../../modes/arcade/eraRules";
import { groupGoalDelta, useGroupSize } from "../../modes/groupGoal";
import { ModeWelcome, WelcomeCards, WelcomeFacts, WelcomeActions, WelcomeSection } from "../ModeWelcome";
import useLastWordsWithNames from "../../hooks/useLastWordsWithNames";
import { sfx } from "../../utils/sfx";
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
  ArcadeTopPills,
  ArcadeCards,
  isCardSeen,
  useArcadeNews,
  type ArcadeCard,
  ArcadeDifficultyOnly,
  ArcadeModeLine,
} from "./ArcadeParts";
import Chevron from "../../atoms/Chevron";

/** An era's last level ends as any other, and the walk to the next one tells
 *  the era is over (asked for by the user: its own screen mixed the era's
 *  points with that level's words). The screens it had are archived (its last
 *  level line by line, ArcadeRoundScoreLines, and then ArcadeEraScore):
 *  `true` brings them back */
const ERA_END_SCREENS: boolean = false;

type Step = "score" | "eraScore" | "next" | "life";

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

/** The level's words, each with its points: all that was played in one
 *  screen, in the board's order (asked for by the user) */
export function PlayedWords({
  last,
  prefix,
  columns,
  summed,
  counting,
  shown,
  settled,
  view,
  onView,
}: {
  last: RoundOutcome;
  /** Their points are in the sum beside: not in the title too */
  summed?: boolean;
  /** Before the title (an era's end: which level they are from) */
  prefix?: string;
  /** Computers: how many columns */
  columns?: number;
  counting?: boolean;
  shown?: boolean;
  settled?: boolean;
  view?: string | null;
  onView?: (view: string | null) => void;
}) {
  const words = useLastWords();
  const myName = useMyName();
  return (
    <PointsWords
      why
      words={words}
      scores={last.wordScores}
      total={summed ? undefined : last.points.letters}
      prefix={prefix}
      columns={columns}
      playerName={myName}
      counting={counting}
      shown={shown}
      settled={settled}
      view={view}
      onView={onView}
    />
  );
}

/** All its words found. (Not the prize for the whole board: the golden words'
 *  extra gets there with one missing) */
export const useWasPerfect = (last: RoundOutcome) =>
  !!useArcadeStore((s) => s.run.perfectLevels)?.includes(last.level);

/** What a level gave besides its words (tiles or lines: PointsExtras) */
export function useLevelExtras(last: RoundOutcome): PointsExtra[] {
  const { t } = useTranslation();
  const p = last.points;
  const perfect = useWasPerfect(last);
  const threshold = p.threshold > 0;
  const texts: Record<LevelExtra["key"], Pick<PointsExtra, "label" | "detail" | "good">> = {
    speed: { label: t("wordPoints.speed"), detail: t("wordPoints.speedDetail", { s: last.secondsLeft }) },
    challenges: {
      label: t("wordPoints.challenges", { count: last.mechanics }),
      detail: t("wordPoints.challengesDetail"),
    },
    board: perfect
      ? { label: t("wordPoints.perfect"), detail: t("wordPoints.perfectDetail"), good: true }
      : { label: t("wordPoints.board", { pct: Math.min(99, last.completionPct) }), detail: t("wordPoints.boardDetail") },
    level: threshold
      ? { label: t("wordPoints.threshold"), detail: t("wordPoints.thresholdDetail", { level: last.level }) }
      : { label: t("wordPoints.level", { level: last.level }), detail: t("wordPoints.levelDetail") },
  };
  return levelExtras(last).map((x) => ({ ...x, ...texts[x.key] }));
}

/** "TU PUNTUACIÓN", or the group's */
export function useScoreLabel() {
  const { t } = useTranslation();
  const isMulti = useGameStore((st) => st.players) === "multi";
  return t(isMulti ? "wordPoints.scoreRoom" : "wordPoints.score");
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
    last?.repeat ? "life" : "score",
  );
  if (!last) return null;
  if (step === "life") return <ArcadeLifeUsed last={last} onAdvance={onAdvance} canAdvance={canAdvance} />;
  if (step === "score")
    return last.eraEnd && ERA_END_SCREENS ? (
      <ArcadeRoundScoreLines last={last} onNext={() => setStep("eraScore")} />
    ) : (
      <ArcadeLevelScore last={last} onNext={() => setStep("next")} />
    );
  // An era's end: what it gave
  if (step === "eraScore")
    return (
      <ArcadeEraScore
        last={last}
        onNext={() => setStep("next")}
        onBack={() => setStep("score")}
      />
    );
  return <ArcadeNext last={last} onAdvance={onAdvance} canAdvance={canAdvance} onBack={() => setStep(last.eraEnd && ERA_END_SCREENS ? "eraScore" : "score")} />;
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
  // What the level brings for the first time this game (its era's rules, its
  // challenge): their cards first, one after another (once: each is seen as
  // it shows), and the button starts the level when none is left
  const news = useArcadeNews();
  const [cards, setCards] = useState<ArcadeCard[]>([]);
  const [at, setAt] = useState(0);
  const start = () => {
    const left = news.filter((c) => !isCardSeen(c));
    if (left.length === 0) return onAdvance();
    setCards(left);
    setAt(0);
  };
  const nextCard = () => {
    const i = cards.findIndex((c) => !isCardSeen(c));
    if (i >= 0) return setAt(i);
    setCards([]);
    if (canAdvance) onAdvance();
  };
  return (
    <div className="arcade-actions">
      {cards.length > 0 && (
        <ArcadeCards
          news
          cards={cards}
          at={at}
          onGo={setAt}
          // Closed with the X or outside: the level doesn't start (the next
          // tap shows the ones left, if any)
          onClose={() => setCards([])}
          onNext={nextCard}
          nextLabel={t(cards.some((c, i) => i !== at && !isCardSeen(c)) ? "arcade.newsNext" : "arcade.newChallengeStart")}
        />
      )}
      {onBack && (
        <button type="button" className="btn arcade-actions__back" onClick={onBack} aria-label={t("arcade.seeSummary")}>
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
  return (
    <WaitingContext.Provider value={waiting}>
      {level === 1 && <JourneyStart />}
      <Shell
        ribbon={t("arcade.era", { era })}
        tone="yellow"
        pills={false}
        className="mode-welcome-screen"
        // (the map the whole run goes over: its first level, waiting)
        map={<ArcadeMap level={level} />}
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
          <WelcomeSection label={t("arcade.welcome.rules", { era })}>
            <WelcomeCards cards={cards} />
          </WelcomeSection>
          <WelcomeSection label={t("arcade.welcome.level")} className="is-level">
            <WelcomeFacts facts={facts} />
          </WelcomeSection>
        </ModeWelcome>
      </Shell>
    </WaitingContext.Provider>
  );
}

// ── Step 2: the walk, and the next level ─────────────────────────────────

/** The walk gets to the next level and this is it: only what comes (its
 *  numbers, its challenges and what its era brings) */
function ArcadeNext({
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
  const era = eraOf(level);
  const next = <ArcadeNextPanel />;
  // (the challenges always over the era's rules)
  const side = (
    <>
      <ArcadeRetosPanel />
      <ArcadeEraRulesPanel era={era} />
    </>
  );
  return (
    <Shell
      ribbon={t("arcade.tabNext", { level })}
      tone="yellow"
      map={<ArcadeMap level={level} />}
      action={
        <StartButton
          label={t("arcade.startLevel", { level })}
          onAdvance={onAdvance}
          canAdvance={canAdvance}
          onBack={onBack}
        />
      }
    >
      <WayToNext last={last} />
      {isMobile ? (
        <div className="babel-v4-panels arcade-panels arcade-panels--next">
          {next}
          {side}
        </div>
      ) : (
        <div className="babel-v4-panels babel-v4-panels--floor arcade-board">
          {next}
          <aside className="arcade-board__side">{side}</aside>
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

/** An era's end, first: what the whole era gave, level by level, and its
 *  last level's words */
function ArcadeEraScore({ last, onNext, onBack }: { last: RoundOutcome; onNext: () => void; onBack?: () => void }) {
  const { t } = useTranslation();
  const next = useGameStore((s) => s.level);
  // (once the level's fanfare has passed; not again when coming back)
  useEffect(() => {
    if (heardEras.has(last)) return;
    return afterFanfare(300, () => {
      heardEras.add(last);
      sfx("era");
    });
  }, [last]);
  const isMobile = useMobileLayout();
  const extras = useLevelExtras(last);
  const scoreLabel = useScoreLabel();
  const end = last.eraEnd!;
  // A level played again (a life spent) scores nothing: not a tile, a note
  const rounds = end.rounds.filter((x) => x.passed);
  const repeated = end.rounds.filter((x) => !x.passed);
  const era = (
    <div>
      <PointsExtras
        tiles
        items={[
          ...rounds.map((x, i) => ({
            key: `${x.level}-${i}`,
            label: t("arcade.colLevel", { level: x.level }),
            value: x.score.total,
            plain: true,
          })),
          { key: "era", label: t("arcade.era", { era: end.era }), value: end.points },
        ]}
      />
      {repeated.length > 0 && (
        <p className="points-layout__note">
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
    </div>
  );
  const action = (
    <div className="arcade-actions">
      {onBack && (
        <button type="button" className="btn arcade-actions__back" onClick={onBack} aria-label={t("arcade.seeScore")}>
          <Chevron className="arcade-actions__chevron" back width={3.5} />
        </button>
      )}
      <button type="button" className="btn babel-climb-btn" onClick={onNext} autoFocus>
        {t("arcade.tabNext", { level: next })}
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
      <div className="points-layout">
        {/* Phones: the era first, then its last level */}
        {isMobile && era}
        <PlayedWords last={last} prefix={t("arcade.colLevel", { level: last.level })} />
        <div className="points-layout__side">
          <PointsExtras items={extras} title={`${t("arcade.colLevel", { level: last.level })} · ${t("wordPoints.besides")}`} />
          {!isMobile && era}
          <PointsBar
            gained={rounds.reduce((n, x) => n + x.score.total, 0) + end.points}
            note={t("wordPoints.inEra")}
            label={scoreLabel}
            from={last.scoreAfter}
            score={last.scoreAfter}
          />
        </div>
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
        <RepeatIcon />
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
      className="arcade-screen--life"
    >
      <LifeUsed
        words={lastLevelWords}
        scores={last.wordScores}
        points={last.letterPoints}
        goal={last.goalPoints}
        lives={lives}
        title={t("arcade.colLevel", { level: last.level })}
        playerName={myName}
      />
    </Shell>
  );
}
