/**
 * INFINITO arcade between rounds: the pieces its screens share (lives and
 * streak on top, the era's strip, the round's numbers, what comes next and
 * its challenges). They use BABEL's classes: the same look.
 */
import { useTranslation } from "react-i18next";

import BabelPanel from "../../atoms/BabelPanel";
import DifficultyTag from "../../atoms/DifficultyTag";
import StatBox from "../../atoms/StatBox";
import { HeartIcon } from "../../atoms/BabelFloorBar";
import useArcadeStore from "../../store/useArcadeStore";
import useGameStore from "../../store/useGameStore";
import useMobileLayout from "../../hooks/useMobileLayout";
import {
  ERA_SIZE,
  eraGivesLife,
  eraLevels,
  eraOf,
  isInfiniteEra,
  isThreshold,
  levelInEra,
  newMechanicsOf,
  objectivePct,
} from "../../modes/arcade/eras";
import { activeMechanics } from "../../modes/arcade";
import type { MechanicKey } from "../../modes/types";

/** "×1,3" */
export const fmtRacha = (x: number) => `×${x.toFixed(1).replace(".", ",")}`;
export const fmtNum = (n: number) => n.toLocaleString("es-ES");

/** The era's name: "ERA 3" or "ERA INFINITA" */
export function useEraName() {
  const { t } = useTranslation();
  return (era: number) =>
    isInfiniteEra(era) ? t("arcade.eraInfinite") : t("arcade.era", { era });
}

/** Lives and streak at the top of the box (like BABEL's lives and coins) */
export function ArcadeTopPills() {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const run = useArcadeStore((s) => s.run);
  const gameDifficulty = useGameStore((s) => s.gameDifficulty);
  const pills = (
    <div className={`babel-purse arcade-purse ${isMobile ? "babel-purse--corner" : "babel-purse--pills"}`}>
      <span className="babel-purse__lives" title={t("arcade.statLives")}>
        <HeartIcon /> {run.lives}
      </span>
      <span className="babel-purse__coins arcade-purse__racha" title={t("arcade.statRacha")}>
        {!isMobile && t("arcade.rachaShort")} {fmtRacha(run.racha)}
      </span>
    </div>
  );
  return isMobile ? (
    pills
  ) : (
    <div className="difficulty-tag babel-top-purse">
      <DifficultyTag gameDifficulty={gameDifficulty} />
      {pills}
    </div>
  );
}

/** Just the difficulty on top (the end screen) */
export function ArcadeDifficultyOnly() {
  const gameDifficulty = useGameStore((s) => s.gameDifficulty);
  return (
    <div className="difficulty-tag">
      <DifficultyTag gameDifficulty={gameDifficulty} />
    </div>
  );
}

/**
 * The era as a strip of its five levels (the last one, the threshold, with
 * a star), the one played or next marked, and what the era's end gives
 * (a life every 3 eras, seconds back).
 */
export function ArcadeEraStrip({
  level,
  mark = "next",
}: {
  /** The level played (mark "lost" / "repeat") or the next one ("next") */
  level: number;
  mark?: "next" | "lost" | "repeat" | "done";
}) {
  const { t } = useTranslation();
  const eraName = useEraName();
  const era = eraOf(level);
  const [first] = eraLevels(era);
  const levels = Array.from({ length: ERA_SIZE }, (_, i) => first + i);
  return (
    <div className="arcade-era-strip" role="img" aria-label={eraName(era)}>
      <span className="arcade-era-strip__name">{eraName(era)}</span>
      <div className="babel-tower arcade-era-strip__tower">
        {levels.map((l) => {
          const done = mark === "done" ? l <= level : l < level;
          const here = l === level && mark !== "done";
          const cls = [
            "babel-tower__floor",
            done && "is-done",
            here && mark === "next" && "is-next",
            here && (mark === "lost" || mark === "repeat") && "is-lost",
            isThreshold(l) && !done && !here && "is-boss",
          ]
            .filter(Boolean)
            .join(" ");
          return (
            <span key={l} className={cls} title={isThreshold(l) ? t("arcade.threshold") : undefined}>
              {here && mark !== "next" ? "✕" : isThreshold(l) && !done ? "★" : l}
              {here && mark === "next" && (
                <span className="babel-tower__next" aria-hidden="true">
                  ▼
                </span>
              )}
            </span>
          );
        })}
        {eraGivesLife(era) && (
          <span className="babel-tower__stop is-shop arcade-era-strip__life" title={t("arcade.lifeGained")}>
            <span>♥</span>
          </span>
        )}
        <span className="babel-tower__stop is-event" title={t("arcade.eraBonus")}>
          <span>+S</span>
        </span>
      </div>
    </div>
  );
}

/** The run's numbers in a row: this round, total, time, era, lives, streak */
export function ArcadeStats({ points, pointsLabel }: { points: number; pointsLabel?: string }) {
  const { t } = useTranslation();
  const run = useArcadeStore((s) => s.run);
  const level = useGameStore((s) => s.level);
  const gameTime = useGameStore((s) => s.gameTime);
  return (
    <div className="stat-grid babel-v4-stats">
      <StatBox accent="yellow" label={pointsLabel ?? t("arcade.statPoints")} value={fmtNum(points)} size="sm" />
      <StatBox accent="cyan" label={t("arcade.statTotal")} value={fmtNum(run.score)} size="sm" />
      <StatBox accent="white" label={t("arcade.statTime")} value={`${gameTime}${t("common.seconds")}`} size="sm" />
      <StatBox
        accent="orange"
        label={t("arcade.statEra")}
        value={isInfiniteEra(eraOf(level)) ? "∞" : eraOf(level)}
        size="sm"
      />
      <StatBox accent="green" label={t("arcade.statLives")} value={run.lives} size="sm" icon={<HeartIcon />} />
      <StatBox accent="pink" label={t("arcade.statRacha")} value={fmtRacha(run.racha)} size="sm" />
    </div>
  );
}

/** What the next level brings: letters, goal, time and challenges */
export function ArcadeNextPanel() {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const level = useGameStore((s) => s.level);
  const gameTime = useGameStore((s) => s.gameTime);
  const randomWord = useGameStore((s) => s.randomWord);
  const mechanics = useGameStore((s) => s.gameMechanics);
  const active = activeMechanics(mechanics);
  const long = !isMobile;
  const label = (k: string) => t(`arcade.next.${k}${long ? "Long" : ""}`);
  const letters = randomWord ? randomWord.length + (mechanics.fake ? 1 : 0) : null;
  const cells = [
    { key: "letters", label: label("letters"), value: letters ?? "…" },
    { key: "goal", label: label("goal"), value: `${objectivePct(level)} %` },
    { key: "time", label: label("time"), value: `${gameTime} ${t("common.seconds")}` },
    { key: "challenges", label: label("challenges"), value: active.length },
  ];
  return (
    <BabelPanel
      tone={isThreshold(level) ? "pink" : "yellow"}
      label={isThreshold(level) ? t("arcade.next.threshold", { level }) : t("arcade.next.title", { level })}
      className="babel-next-panel arcade-next-panel"
    >
      <dl className="babel-next-panel__grid" data-cells={cells.length} style={{ "--cells": cells.length } as React.CSSProperties}>
        {cells.map((c) => (
          <div key={c.key} className={`babel-next-panel__cell is-${c.key}`}>
            <dt>{c.label}</dt>
            <dd>{c.value}</dd>
          </div>
        ))}
      </dl>
      <span className="babel-next-panel__tag">
        {isThreshold(level)
          ? t("arcade.next.thresholdTag")
          : levelInEra(level) === 1
            ? t("arcade.next.newEraTag")
            : t("arcade.next.after", { level: level + 1 })}
      </span>
    </BabelPanel>
  );
}

/** The next level's challenges, one line each (the era's new one marked) */
export function ArcadeRetosPanel() {
  const { t } = useTranslation();
  const level = useGameStore((s) => s.level);
  const mechanics = useGameStore((s) => s.gameMechanics);
  const active = activeMechanics(mechanics);
  const fresh = newMechanicsOf(eraOf(level));
  return (
    <BabelPanel tone="cyan" label={t("arcade.retosTitle", { level })} className="arcade-retos-panel">
      {active.length === 0 ? (
        <p className="babel-panel__empty">{t("arcade.retosNone")}</p>
      ) : (
        <ul className="arcade-retos">
          {active.map((k) => (
            <RetoRow key={k} id={k} isNew={fresh.includes(k)} />
          ))}
        </ul>
      )}
    </BabelPanel>
  );
}

export function RetoRow({ id, isNew = false }: { id: MechanicKey; isNew?: boolean }) {
  const { t } = useTranslation();
  return (
    <li className={`arcade-reto arcade-reto--${id}`}>
      <span className={`arcade-reto__tile mechanic-chip--${id}`} aria-hidden="true" />
      <span className="arcade-reto__text">
        <strong>
          {t(`mechanicChips.${id}.short`)}
          {isNew && <span className="babel-card__badge">{t("arcade.new")}</span>}
        </strong>
        <small>{t(`arcade.retoDesc.${id}`)}</small>
      </span>
    </li>
  );
}
