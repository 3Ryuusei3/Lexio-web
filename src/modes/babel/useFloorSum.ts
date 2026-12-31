/**
 * What a floor gave, line by line, in its groups, and what its multiplier is
 * made of: its points screen (BabelFloorScore) and its summary from the tower
 * (BabelFloorWindow) say the same.
 */
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import { formatMultiplier } from "../../atoms/BabelCard";
import type { PointsExtra } from "../../atoms/PointsExtras";
import useMobileLayout from "../../hooks/useMobileLayout";
import { computeEffects, sourceCard, type OwnedCard } from "./cards";
import {
  BOSS_BONUS,
  BOSS_TIME_BONUS_PER_SECOND,
  COIN_EARN_POINTS,
  TIME_BONUS_PER_SECOND,
  floorClimbPoints,
  floorCoinPoints,
  floorCoinsParts,
  floorMultiplier,
  floorTimeBonus,
  multiplierParts,
  perfectBonus,
  runPoints,
  type FloorResult,
  type MultiplierPart,
} from "./economy";
import useFloorGuard from "./useFloorGuard";

/** One line: what it is, and what it gives in points and/or coins */
export interface Line {
  key: string;
  label: string;
  detail?: string;
  /** The card behind it (its tile shows) */
  card?: string;
  points?: number;
  coins?: number;
}

/** What acts on the whole floor, not on its words (their own points have
 *  the rest in: `run.wordScores`) */
export const ON_THE_FLOOR = new Set(["bonusFloor", "hotFloor", "eliteFloor", "fate", "noLives", "bloodletting", "alchemy"]);

/** What gives points and coins, in five groups: the words (their cards in),
 *  what acts on the floor, the time, the floor and the coins */
const GROUPS = ["words", "cards", "time", "floor", "coins"] as const;
export type Group = (typeof GROUPS)[number];
const GROUP_OF: Record<string, Group> = {
  words: "words",
  climb: "floor",
  perfect: "floor",
  perfectElite: "floor",
  coinPoints: "coins",
  time: "time",
  boss: "floor",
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

export interface FloorGroup {
  key: Group;
  parts: Line[];
  points: number;
}

export const formatPoints = (n: number) => Math.round(n).toLocaleString("es-ES");

/** `results`: the run's floors up to this one; `cards`: the ones it was
 *  played with */
export default function useFloorSum(result: FloorResult | undefined, results: FloorResult[], cards: OwnedCard[]) {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const floor = result?.floor ?? 1;
  const effects = useMemo(() => computeEffects(cards), [cards]);
  const { level: guardLevel } = useFloorGuard();
  const { groups, multParts, mult, coinMult, coinsWon, runBefore, runNow } = useMemo(() => {
    if (!result)
      return {
        groups: [] as FloorGroup[],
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
    // (beating the boss: only seen from the tower, the run ends there)
    add({
      key: "boss",
      label: t("babel.boss"),
      points: result.boss ? BOSS_BONUS + result.timeLeft * BOSS_TIME_BONUS_PER_SECOND : 0,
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
  return { groups, multParts, mult, coinMult, coinsWon, runBefore, runNow, pointsOf, extras, subtotal };
}
