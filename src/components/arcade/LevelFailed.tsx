/**
 * A level lost in INFINITO (asked for by the user), on the same ground as
 * the walk to the next one (LevelCrossing): its tile fills up as far as the
 * goal was reached, falls short and empties, it gets dark, and the sign says
 * how much was missing. Calm too: nothing flashes nor spins. Once per game; a
 * tap or a key skips it. BABEL's: BabelClimb, `lost`.
 */
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { levelWay } from "../../modes/arcade/landscape";
import { eraOf } from "../../modes/arcade/eras";
import type { RoundOutcome } from "../../modes/arcade/run";
import useSkip from "../../hooks/useSkip";
import { LevelTile } from "./ArcadeMap";
import { fmtNum } from "./ArcadeParts";
import CrossingLand from "./CrossingLand";
import CrossingScreen from "./CrossingScreen";
import { crossed } from "./crossed";

/** (they go with the ones in levelCrossing.scss, `.level-cross--failed`) */
const SHORT_MS = 1750;
const OVER_MS = 4000;

function Failed({ last, onDone }: { last: RoundOutcome; onDone: () => void }) {
  const { t } = useTranslation();
  const { level, letterPoints, goalPoints } = last;
  const [stage, setStage] = useState<"trying" | "short">("trying");
  const era = eraOf(level);
  // (the way to the next one: the view stays on this one)
  const way = useMemo(() => levelWay(level + 1), [level]);
  const done = useSkip(onDone);

  useEffect(() => {
    const ids = [
      setTimeout(() => setStage("short"), SHORT_MS),
      setTimeout(() => done.current(), OVER_MS),
    ];
    return () => {
      ids.forEach(clearTimeout);
    };
  }, [done]);

  return (
    <CrossingScreen
      className={`failed is-${stage}`}
      era={era}
      skies={[{ era, seed: `failed-${era}` }]}
      way={way}
      vars={{
        "--total": `${OVER_MS}ms`,
        // (however close it was, it's seen that it didn't get there)
        "--short": `${(100 - Math.min(0.92, Math.max(0, letterPoints / Math.max(1, goalPoints))) * 100).toFixed(1)}%`,
      }}
      sign={
        <>
          <b>{t("common.missing", { n: fmtNum(Math.max(1, goalPoints - letterPoints)) })}</b>
          <span>{t("arcade.failed.level", { level, points: fmtNum(letterPoints), goal: fmtNum(goalPoints) })}</span>
        </>
      }
      onSkip={() => done.current()}
    >
      <CrossingLand way={way} />
      <span className="level-cross__dark" />
      <div className="level-cross__way level-cross__way--tiles" aria-hidden="true">
        {way.tiles
          .filter((x) => x.level <= level + 1)
          .map(({ level: l, x, y }) => {
            const here = l === level;
            return (
              <LevelTile
                key={l}
                level={l}
                x={x}
                y={y}
                state={l < level ? "done" : !here ? "off" : stage === "short" ? "failed" : "now"}
                here={here}
                star={false}
              />
            );
          })}
      </div>
    </CrossingScreen>
  );
}

/** The first time its screen is seen (not on coming back to it) */
export default function LevelFailed({ last }: { last: RoundOutcome | null }) {
  const [on, setOn] = useState(
    () => !!last && last.gameOver && last.letterPoints < last.goalPoints && !crossed.has(last),
  );
  useEffect(() => {
    if (last) crossed.add(last);
  }, [last]);
  return on && last ? <Failed last={last} onDone={() => setOn(false)} /> : null;
}
