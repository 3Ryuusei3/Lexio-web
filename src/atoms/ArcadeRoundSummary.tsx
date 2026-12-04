import { useTranslation } from "react-i18next";

import useArcadeStore from "../store/useArcadeStore";
import useGameStore from "../store/useGameStore";
import {
  ERA_SIZE,
  eraOf,
  isInfiniteEra,
  levelInEra,
  newMechanicsOf,
} from "../modes/arcade/eras";

const fmtRacha = (x: number) => x.toFixed(1).replace(".", ",");

/**
 * INFINITO arcade, between rounds: where the run is (era, level of the
 * era, streak, lives) and what the last round gave, line by line like
 * BABEL's calculator.
 */
export default function ArcadeRoundSummary() {
  const { t } = useTranslation();
  const last = useArcadeStore((s) => s.last);
  const run = useArcadeStore((s) => s.run);
  const level = useGameStore((s) => s.level);
  if (!last) return null;

  const era = eraOf(level);
  const p = last.points;
  const rows: [string, number, Record<string, unknown>?][] = (
    [
      ["rowLetters", p.letters],
      ["rowLevel", p.level],
      ["rowChallenges", p.challenges],
      ["rowSpeed", p.speed],
      ["rowQuality", p.quality],
      ["rowThreshold", p.threshold],
    ] as [string, number][]
  ).filter(([, v]) => v > 0);
  const nextNew = last.eraEnd ? newMechanicsOf(last.eraEnd.era + 1) : [];

  return (
    <div className="arcade-summary">
      <div className="arcade-summary__chips">
        <span className="arcade-chip arcade-chip--era">
          {isInfiniteEra(era) ? t("arcade.eraInfinite") : t("arcade.era", { era })}
          {" · "}
          {t("arcade.level", { n: levelInEra(level) }).replace("/5", `/${ERA_SIZE}`)}
        </span>
        <span className="arcade-chip arcade-chip--racha">
          {t("arcade.racha", { x: fmtRacha(run.racha) })}
        </span>
        {run.lives > 0 && (
          <span className="arcade-chip arcade-chip--life">
            ♥ {t("arcade.lives", { count: run.lives })}
          </span>
        )}
      </div>
      <div className="arcade-summary__table" role="table">
        <div className="arcade-summary__head">{t("arcade.roundPoints")}</div>
        {rows.map(([key, v]) => (
          <div key={key} className="arcade-summary__row" role="row">
            <span>{t(`arcade.${key}`)}</span>
            <b>+{v}</b>
          </div>
        ))}
        {last.rachaBefore > 1 && (
          <div className="arcade-summary__row arcade-summary__row--racha" role="row">
            <span>{t("arcade.rowRacha")}</span>
            <b>×{fmtRacha(last.rachaBefore)}</b>
          </div>
        )}
        {last.eraEnd && (
          <div className="arcade-summary__row arcade-summary__row--era" role="row">
            <span>{t("arcade.rowEra", { era: last.eraEnd.era })}</span>
            <b>+{last.eraEnd.points}</b>
          </div>
        )}
        <div className="arcade-summary__row arcade-summary__row--total" role="row">
          <span>{t("arcade.total")}</span>
          <b>+{last.gained}</b>
        </div>
      </div>
      {last.eraEnd && (
        <p className="arcade-summary__notice arcade-summary__notice--era">
          {t("arcade.eraDone", { era: last.eraEnd.era })}
          {last.eraEnd.lifeGained && <> · ♥ {t("arcade.lifeGained")}</>}
          {nextNew.length > 0 && (
            <>
              {" · "}
              {t("arcade.nextEra", {
                name: nextNew.map((k) => t(`mechanicChips.${k}.long`)).join(" + "),
              })}
            </>
          )}
        </p>
      )}
    </div>
  );
}
