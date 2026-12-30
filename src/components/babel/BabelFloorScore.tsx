import { useEffect, useMemo, useState, type ReactNode } from "react";
import useFollowReveal from "../../hooks/useFollowReveal";
import { useTranslation } from "react-i18next";

import type { PointsExtra } from "../../atoms/PointsExtras";
import PointsSheet from "../../atoms/PointsSheet";
import PointsWords from "../../atoms/PointsWords";
import ReasonSign from "../../atoms/ReasonSign";
import useGameStore from "../../store/useGameStore";
import useLastWordsWithNames from "../../hooks/useLastWordsWithNames";
import BabelScroll from "../../atoms/BabelScroll";
import BabelTopPurse from "../../atoms/BabelTopPurse";
import { BabelBonusGot } from "./BabelPanels";
import MultiplierList from "../../atoms/MultiplierList";
import { Coin } from "../../atoms/BabelFloorBar";
import { formatMultiplier } from "../../atoms/BabelCard";
import { BabelSideTower } from "../../atoms/BabelTower";
import BabelPanelActions from "./BabelPanelActions";
import useBabelStore from "../../store/useBabelStore";
import useMobileLayout from "../../hooks/useMobileLayout";
import useSettled from "../../modes/babel/useSettled";
import useCaptainName from "../../modes/babel/useCaptainName";
import { continueAfterScore } from "../../modes/babel/controller";
import { canSteer, sendBabelAction } from "../../modes/babel/room";
import { computeEffects, sourceCard } from "../../modes/babel/cards";
import useFloorGuard from "../../modes/babel/useFloorGuard";
import {
  floorMultiplier,
  multiplierParts,
  runPoints,
  type MultiplierPart,
  floorCoinsParts,
  floorTimeBonus,
  TIME_BONUS_PER_SECOND,
  COIN_EARN_POINTS,
  floorClimbPoints,
  floorCoinPoints,
  perfectBonus,
} from "../../modes/babel/economy";
import { BabelReviewActions } from "../../atoms/BabelReview";
import PointsWindow from "../../atoms/PointsWindow";
import { useWordsLine } from "../../hooks/useWordsLine";
import BabelTowerButton from "../../atoms/BabelTowerButton";
import FitText from "../../atoms/FitText";
import { useClimbing } from "../../modes/babel/climbing";
import { sfx } from "../../utils/sfx";
import useTallySound, { afterFanfare } from "../../hooks/useTallySound";

/** Time between two lines appearing */
const STEP_MS = 340;
/** The words come in, one after another */
const WORDS_MS = 850;

/** One line: what it is, and what it gives in points and/or coins */
interface Line {
  key: string;
  label: string;
  detail?: ReactNode;
  /** The card behind it (its tile shows) */
  card?: string;
  points?: number;
  coins?: number;
}

/** What acts on the whole floor, not on its words (their own points have
 *  the rest in: `run.wordScores`) */
const ON_THE_FLOOR = new Set(["bonusFloor", "hotFloor", "eliteFloor", "fate", "noLives", "bloodletting", "alchemy"]);

/** What gives points and coins, in five groups: the words (their cards in),
 *  what acts on the floor, the time, the floor and the coins */
const GROUPS = ["words", "cards", "time", "floor", "coins"] as const;
type Group = (typeof GROUPS)[number];
const GROUP_OF: Record<string, Group> = {
  words: "words",
  climb: "floor",
  perfect: "floor",
  perfectElite: "floor",
  coinPoints: "coins",
  time: "time",
};
const groupOf = (l: Line): Group =>
  GROUP_OF[l.key] ??
  // (lines of coins alone)
  (l.points ? null : "coins") ??
  (l.key.startsWith("c-") || (l.key.startsWith("x-") && !ON_THE_FLOOR.has(l.card ?? "")) ? "words" : "cards");

/** What a card that multiplies a whole floor did (its row's detail) */
const floorCardDetail = (
  id: string,
  e: ReturnType<typeof computeEffects>,
  t: (key: string, o?: Record<string, unknown>) => string,
): string | undefined => {
  const m =
    id === "bolt"
      ? e.boltMultiplier
      : id === "exact"
        ? e.exactMultiplier
        : id === "tightrope"
          ? e.tightropeMultiplier
          : id === "phoenix"
            ? e.phoenixMultiplier
            : null;
  if (m !== null) return `×${formatMultiplier(m)}`;
  // (what each second gave over its usual points, the time's row)
  if (id === "rush") {
    return t("babel.score.rushDetail", { n: TIME_BONUS_PER_SECOND * (e.timeRewardFactor - 1) });
  }
  return undefined;
};

export default function BabelFloorScore({ review = false }: { review?: boolean }) {
  const { t } = useTranslation();
  const settled = useSettled();
  const isMobile = useMobileLayout();
  const floor = useBabelStore((s) => s.floor);
  const cards = useBabelStore((s) => s.cards);
  const results = useBabelStore((s) => s.results);
  const coins = useBabelStore((s) => s.coins);
  const multi = useBabelStore((s) => s.multi);
  const captainName = useCaptainName();
  const mine = !multi || canSteer();
  const result = results[results.length - 1];
  const effects = useMemo(() => computeEffects(cards), [cards]);

  const words = useLastWordsWithNames(useGameStore((s) => s.lastLevelWords), multi);
  const scores = useBabelStore((s) => s.wordScores);
  const myName = useGameStore((s) => s.playerName);

  const { level: guardLevel } = useFloorGuard();
  const { groups, multParts, mult, coinMult, coinsWon, runBefore, runNow } = useMemo(() => {
    if (!result)
      return {
        groups: [] as { key: Group; parts: Line[]; points: number }[],
        multParts: [] as MultiplierPart[],
        mult: 1,
        coinMult: 1,
        coinsWon: 0,
        runBefore: 0,
        runNow: 0,
      };
    const multParts = multiplierParts(cards, results, result);
    const name = (id: string) =>
      t(id === "bossGuard" && guardLevel < 2 ? `wordPoints.why.guard${guardLevel}` : `babel.cards.${id}.name`);
    const from = result.pointsFrom ?? { base: result.points, cards: {}, extra: {} };
    const parts = floorCoinsParts(result, effects);
    const lines: Line[] = [];
    const add = (l: Line) => {
      if (l.points || l.coins) lines.push(l);
    };
    add({
      key: "words",
      label: t("babel.score.words"),
      detail: t("babel.score.wordsDetail", { n: result.wordsFound }),
      points: Math.round(from.base),
    });
    for (const [id, v] of Object.entries(from.cards)) {
      add({ key: `c-${id}`, label: name(id), card: id, points: Math.round(v) });
    }
    for (const [id, v] of Object.entries(from.extra)) {
      add({ key: `x-${id}`, label: name(id), card: id, points: Math.round(v) });
    }
    add({
      key: "climb",
      label: t("babel.score.climb"),
      detail:
        t("babel.score.climbDetail", { floor: result.floor }) +
        (effects.climbPointsFactor !== 1 ? ` × ${effects.climbPointsFactor}` : ""),
      points: floorClimbPoints(result, effects),
      coins: parts.climb,
    });
    add({
      key: "beyond",
      label: t("babel.score.coinsBeyond"),
      detail: t("babel.score.coinsBeyondDetail"),
      coins: parts.beyond,
    });
    add({
      key: "time",
      label: t("babel.score.time"),
      detail: `${result.timeLeft} ${t("common.seconds")}`,
      points: floorTimeBonus(result, effects),
      coins: parts.time,
    });
    add({
      key: "perfect",
      label: t("babel.score.perfect"),
      points: result.perfect ? perfectBonus(effects) : 0,
      coins: parts.perfect,
    });
    add({ key: "pocket", label: name("pocket"), card: "pocket", coins: parts.words });
    // (Cosecha's coins: Larguísimas gives them now, unless an old run has it)
    const harvestCard = sourceCard(cards, "harvest");
    add({
      key: "harvest",
      label: name(harvestCard),
      card: harvestCard,
      coins: parts.longWords,
    });
    // (Prisa mejorada, Rayo and old Atajo give these coins: the one you
    // have names it)
    const fastCard = sourceCard(cards, "fastCoins");
    add({ key: "hurry", label: name(fastCard), card: fastCard, coins: parts.fast });
    // (Domador mejorado does it now; old runs may still own Coleccionista)
    const challengesCard = sourceCard(cards, "challengeCoins");
    add({
      key: "collector",
      label: name(challengesCard),
      card: challengesCard,
      detail: t("babel.score.challengesDetail", { n: result.challenges ?? 0 }),
      coins: parts.challenges,
    });
    add({
      key: "brokenClock",
      label: name("brokenClock"),
      card: "brokenClock",
      coins: parts.steady,
    });
    // The coins earned also give points (spending them doesn't take them away)
    add({
      key: "coinPoints",
      label: t("babel.score.coinPoints"),
      detail: t("babel.score.coinPointsDetail", {
        n: result.coins,
        p: COIN_EARN_POINTS + effects.coinPointsBonus,
      }),
      points: floorCoinPoints(result, effects),
    });
    // Perfeccionista and Apuesta act on everything above
    add({
      key: "perfection",
      label: name("perfectionist"),
      card: "perfectionist",
      detail: `×${formatMultiplier(effects.perfectFloorMultiplier)}`,
      points: result.perfection ?? 0,
    });
    if (result.perfectElite) {
      add({
        key: "perfectElite",
          label: t("babel.score.perfectElite"),
        detail: t("babel.score.perfectEliteDetail"),
        points: result.perfectElite,
      });
    }
    // Cards that multiply the whole floor (Rayo, Justo, Equilibrista,
    // Fénix) and A toda prisa's seconds
    for (const [id, v] of Object.entries(result.cardBonusBy ?? {})) {
      // (Fénix is inside Segunda vida mejorada now: it names it, unless an
      // old run still has Fénix)
      const shown = id === "phoenix" ? sourceCard(cards, "phoenix") : id;
      add({
        key: `f-${id}`,
          label: name(shown),
        card: shown,
        detail: floorCardDetail(id, effects, t),
        points: v,
      });
    }
    if (result.bet) {
      add({
        key: "bet",
          label: name("bet"),
        card: "bet",
        detail:
          result.bet > 0
            ? t("babel.score.betWon", { x: formatMultiplier(result.betX ?? 1 + effects.betWin) })
            : t("babel.score.betLost", { x: formatMultiplier(result.betX ?? 1 / (1 - effects.betLoss)) }),
        points: result.bet,
      });
    }
    const groups = GROUPS.map((key) => {
      const parts = lines.filter((l) => groupOf(l) === key);
      return { key, parts, points: parts.reduce((n, l) => n + (l.points ?? 0), 0) };
    }).filter((g) => g.parts.length > 0);
    return {
      groups,
      multParts,
      // Multipliers: this floor's for the points (the pacts it was played
      // with, and the floors passed: those count for the whole run),
      // Codicia's for the coins
      mult: floorMultiplier(result, results, effects),
      coinMult: parts.multiplier,
      coinsWon: result.coins,
      // The run's points so far (every floor × the pacts), before and after
      runBefore: result.scoreBefore ?? runPoints(results.slice(0, -1), effects),
      runNow: result.scoreAfter ?? runPoints(results, effects),
    };
  }, [result, results, effects, cards, t, guardLevel]);

  const pointsOf = (key: Group) => groups.find((g) => g.key === key)?.points ?? 0;
  const partsOf = (key: Group) => groups.find((g) => g.key === key)?.parts ?? [];
  const subtotal = groups.reduce((n, g) => n + g.points, 0);
  const extras: PointsExtra[] = [
    {
      key: "cards",
      label: t("babel.score.groups.cards"),
      detail: partsOf("cards")
        .filter((l) => l.points)
        .map((l) => l.label)
        .join(" · "),
      value: pointsOf("cards"),
    },
    {
      key: "time",
      label: t("babel.score.groups.time"),
      detail: t("wordPoints.speedDetail", { s: result?.timeLeft ?? 0 }),
      value: pointsOf("time"),
    },
    {
      key: "floor",
      label: result?.perfect ? t("wordPoints.perfect") : t("babel.score.floorTotal", { floor }),
      detail: t(result?.perfect ? "wordPoints.perfectDetail" : "wordPoints.levelDetail"),
      value: pointsOf("floor"),
      good: result?.perfect,
    },
    {
      key: "coins",
      label: isMobile ? t("babel.score.groups.coins") : t("babel.score.coinsTile", { count: coinsWon }),
      detail: t("babel.score.coinsTileDetail", { p: COIN_EARN_POINTS + effects.coinPointsBonus }),
      value: pointsOf("coins"),
    },
  ].filter((x) => x.value !== 0);
  const { line: wordsLine, view, setView } = useWordsLine(pointsOf("words"), scores);
  const items = [wordsLine, ...extras];

  // The words, the rest one by one, the multiplier and the run's score
  const steps = items.length + 2;
  // (looked at again: all at once)
  const [shown, setShown] = useState(review ? steps : 0);
  const [skipped, setSkipped] = useState(review);
  const done = shown >= steps;
  // (the screen follows the lines down as they come)
  useFollowReveal(shown, ".points-extras__item, .points-sheet__mult, .points-sheet__score");
  // (the tower is still over it, winning the floor: the lines wait)
  const climbing = useClimbing((c) => c.on) && !review;
  useEffect(() => {
    if (done || climbing) return;
    // The first line waits for the round's fanfare to pass
    if (shown === 0) return afterFanfare(400, () => setShown(1));
    const id = setTimeout(() => setShown((n) => n + 1), shown === 1 ? WORDS_MS : STEP_MS);
    return () => clearTimeout(id);
  }, [shown, done, climbing]);
  // A tick per line, higher each time, and the total (once per floor;
  // looked at again, quiet)
  useTallySound(review || !result ? null : result, shown, steps, skipped);
  const skip = () => {
    setSkipped(true);
    setShown(steps);
  };
  // Where it all comes from, line by line (tapped, once all is counted)
  const [detail, setDetail] = useState(false);

  // The coins fly to the purse as they come
  const coinsAt = extras.findIndex((x) => x.key === "coins");
  const coinsIn = shown > (coinsAt >= 0 ? coinsAt + 1 : extras.length);
  const [purseCoins, setPurseCoins] = useState(coins - coinsWon);
  useEffect(() => {
    if (!coinsIn) return;
    if (skipped || coinsWon <= 0) {
      setPurseCoins(coins);
      return;
    }
    const from = document.querySelector('.babel-screen--score [data-key="coins"] b');
    const purse = document.querySelector(".babel-screen--score .babel-purse__coins");
    flyCoins(from, purse, Math.min(coinsWon, 8), () => {
      setPurseCoins(coins);
      if (!review) sfx("coin");
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [coinsIn]);

  const action = review ? (
    <BabelReviewActions view="score" />
  ) : !done ? (
    <button type="button" className="btn btn--ghost babel-climb-btn" onClick={skip}>
      {t("babel.score.skip")}
    </button>
  ) : mine ? (
    <button
      type="button"
      className="btn btn--babel babel-climb-btn"
      onClick={() => settled && (multi ? sendBabelAction({ type: "continue" }) : continueAfterScore())}
      autoFocus
    >
      {result?.bonus ? t("babel.ante.startShort", { floor: floor + 1 }) : t("babel.ante.toChoice")}
    </button>
  ) : (
    <button type="button" className="btn btn--babel" disabled>
      <FitText>{t("babel.room.waitingFor", { name: captainName ?? "" })}</FitText>
    </button>
  );

  return (
    <>
      <div
        className="game__container babel-screen babel-screen--v4 babel-screen--floor babel-screen--score"
        onClick={done ? undefined : skip}
      >
        <BabelPanelActions />
        <BabelTopPurse coins={review ? undefined : purseCoins} />
        <h1 className="screen-ribbon screen-ribbon--green">
          {result?.bonus
            ? t("babel.bonusFloorDone")
            : result?.perfect
              ? t("babel.choice.perfect", { floor })
              : t("babel.choice.title", { floor })}
        </h1>
        <BabelScroll>
          <BabelSideTower floor={floor} passed />
          {/* An elite floor's bonus (the rare card comes next) */}
          {result?.eliteBonus && (
            <BabelBonusGot
              id={result.eliteBonus}
              power={cards.find((c) => c.id === result.eliteBonus)?.power ?? 1}
            />
          )}
          <div className="points-layout">
            <PointsWords
              why
              words={words}
              scores={scores}
              playerName={multi ? myName : undefined}
              counting={!skipped}
              shown={shown > 0}
              settled={done}
              view={view}
              onView={setView}
            />
            <PointsSheet
              title={t("wordPoints.sheet.floorTitle", { floor })}
              items={items}
              multiplier={{
                label: t("babel.score.multipliers"),
                detail: t("wordPoints.sheet.over", { n: formatPoints(subtotal) }),
                value: `×${formatMultiplier(mult)}`,
                onOpen: () => setDetail(true),
              }}
              totalLabel={t("wordPoints.sheet.floorTotal")}
              total={Math.round(subtotal * mult)}
              scoreLabel={t(multi ? "wordPoints.scoreRoom" : "wordPoints.score")}
              scoreBefore={runBefore}
              score={runNow}
              shown={shown}
              settled={done}
              instant={skipped}
            />
          </div>
          {!isMobile && <div className="babel-v4-actions">{action}</div>}
        </BabelScroll>
      </div>
      {isMobile && (
        <div className="screen-actions">
          {action}
          {!review && <BabelTowerButton />}
        </div>
      )}
      {detail && (
        <FloorDetail
          title={t("babel.score.floorTotal", { floor })}
          groups={groups}
          mult={mult}
          coinMult={coinMult}
          coinsWon={coinsWon}
          multParts={multParts}
          onClose={() => setDetail(false)}
        />
      )}
    </>
  );
}

const formatPoints = (n: number) => Math.round(n).toLocaleString("es-ES");

/** Where a floor's points and coins come from, line by line (the cards that
 *  act on its words too), and what its multiplier is made of */
function FloorDetail({
  title,
  groups,
  mult,
  coinMult,
  coinsWon,
  multParts,
  onClose,
}: {
  title: string;
  groups: { key: Group; parts: Line[]; points: number }[];
  mult: number;
  coinMult: number;
  coinsWon: number;
  multParts: MultiplierPart[];
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const signed = (n: number) => (n < 0 ? "−" : "+") + formatPoints(Math.abs(n));
  return (
    <PointsWindow title={title} onClose={onClose}>
          <div className="babel-floor-detail__groups">
            {groups.map((g) => (
              <section key={g.key}>
                <h3>
                  {t(`babel.score.groups.${g.key}`)}
                  {!!g.points && <b>{signed(g.points)}</b>}
                </h3>
                <ul>
                  {g.parts.map((l) => (
                    <li key={l.key}>
                      {l.card && <ReasonSign id={l.card} other={ON_THE_FLOOR.has(l.card) ? "event" : "item"} />}
                      <span>
                        {l.label} {l.detail && <small>{l.detail}</small>}
                      </span>
                      {!!l.points && <b className={l.points < 0 ? "is-minus" : ""}>{signed(l.points)}</b>}
                      {!!l.coins && (
                        <b className="babel-score__coins">
                          <Coin />
                          {l.coins}
                        </b>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <section>
            <h3>
              {t("babel.score.multipliers")} <b>×{formatMultiplier(mult)}</b>
            </h3>
            <MultiplierList parts={multParts} />
            {coinMult !== 1 && (
              <p className="babel-floor-detail__coins">
                {t("babel.score.tabCoins")} ×{formatMultiplier(coinMult)} = {coinsWon}
              </p>
            )}
          </section>
    </PointsWindow>
  );
}

/** A few coins fly from one place to another; `done` when the last lands */
function flyCoins(from: Element | null, to: Element | null, n: number, done: () => void) {
  if (!from || !to || n <= 0) {
    done();
    return;
  }
  const a = from.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  const x0 = a.left + a.width / 2;
  const y0 = a.top + a.height / 2;
  const x1 = b.left + b.width / 2;
  const y1 = b.top + b.height / 2;
  let left = n;
  for (let i = 0; i < n; i++) {
    const coin = document.createElement("span");
    coin.className = "babel-fx__coin";
    coin.style.left = `${x0}px`;
    coin.style.top = `${y0}px`;
    document.body.appendChild(coin);
    const anim = coin.animate(
      [
        { transform: "translate(-50%, -50%) scale(0.6)", opacity: 0 },
        {
          transform: `translate(calc(-50% + ${(i % 3) * 10 - 10}px), calc(-50% - 1.5rem)) scale(1.1)`,
          opacity: 1,
          offset: 0.3,
        },
        {
          transform: `translate(calc(-50% + ${x1 - x0}px), calc(-50% + ${y1 - y0}px)) scale(0.8)`,
          opacity: 1,
        },
      ],
      { duration: 900, delay: i * 100, easing: "cubic-bezier(0.45, 0, 0.7, 1)", fill: "both" },
    );
    anim.onfinish = () => {
      coin.remove();
      to.animate?.([{ scale: "1" }, { scale: "1.12" }, { scale: "1" }], { duration: 240 });
      left -= 1;
      if (left === 0) done();
    };
  }
}
