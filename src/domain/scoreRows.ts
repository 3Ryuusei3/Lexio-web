/**
 * Where a game's points came from, a row for each part that gave some: the
 * end of a game, the player's HISTORIAL and the admin's page of a game.
 */
import type { TFunction } from "i18next";

import type { RunTotals } from "../modes/arcade/run";
import { computeEffects, type OwnedCard } from "../modes/babel/cards";
import {
  BOSS_BONUS,
  COIN_VALUE,
  floorsPassed,
  perfectBonus,
  type FloorResult,
  type ScoreBreakdown,
} from "../modes/babel/economy";

export interface PointsRow {
  label: string;
  detail?: string;
  value: number;
}

export function arcadeScoreRows(tt: Partial<RunTotals>, t: TFunction) {
  const n = (v: number | undefined) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  const rows: (PointsRow & { key: string })[] = [
    {
      key: "letters",
      label: t("arcade.end.letters"),
      detail: t("arcade.end.lettersDetail", { n: n(tt.words) }),
      value: n(tt.letters),
    },
    // (what each era's end gave too: its last level's. The eras have no line
    // of their own: the user)
    { key: "levels", label: t("arcade.end.levels"), value: n(tt.levels) + n(tt.eras) },
    { key: "speed", label: t("arcade.end.challengesSpeed"), value: n(tt.challenges) + n(tt.speed) },
    { key: "quality", label: t("arcade.end.qualityThresholds"), value: n(tt.quality) + n(tt.thresholds) },
    { key: "perfect", label: t("arcade.end.perfect"), value: n(tt.perfect) },
  ].filter((r) => r.value > 0);
  return rows;
}

export function babelScoreRows(
  { score, results, cards, coins }: { score: ScoreBreakdown; results: FloorResult[]; cards: OwnedCard[]; coins: number | null },
  t: TFunction,
) {
  const climbed = floorsPassed(results);
  const perfectCount = results.filter((r) => r.perfect).length;
  const coinsEarned = results.reduce((s, r) => s + (r.coins ?? 0), 0);
  const timeLeft = results
    .filter((r) => !r.boss)
    .reduce((s, r) => s + (r.timeLeft ?? 0), 0);
  const bossResult = results.find((r) => r.boss);
  const flat = perfectBonus(computeEffects(cards));
  const shares = score.perfects - perfectCount * flat;

  const rows: PointsRow[] = [
    { label: t("babel.summary.letters"), value: score.letters },
    {
      label: t("babel.summary.climb"),
      detail: t("babel.summary.climbDetail", { n: climbed }),
      value: score.climb ?? 0,
    },
    {
      label: t("babel.summary.coinsEarned"),
      detail: t("babel.summary.coinsEarnedDetail", { n: coinsEarned }),
      value: score.coinsEarned ?? 0,
    },
    {
      label: t("babel.summary.time"),
      detail: t("babel.summary.timeDetail", { s: timeLeft }),
      value: score.time,
    },
    {
      label: t("babel.summary.perfects"),
      // (and what the perfect ones add as a share of their points)
      detail: [`${perfectCount} × ${flat}`, ...(shares > 0 ? [`+${shares}`] : [])].join(" "),
      value: score.perfects,
    },
    { label: t("babel.summary.bet"), value: score.bet },
    { label: t("babel.summary.floorCards"), value: score.cards },
    {
      label: t("babel.summary.boss"),
      detail: bossResult
        ? t("babel.summary.bossDetail", {
            bonus: BOSS_BONUS,
            s: bossResult.timeLeft,
          })
        : undefined,
      value: score.boss,
    },
    {
      label: t("babel.summary.coinsRow"),
      detail: coins != null ? `${coins} × ${COIN_VALUE}` : undefined,
      value: score.coins,
    },
  ].filter((r) => r.value);
  return rows;
}
