/**
 * A level lost in INFINITO (asked for by the user), on the same ground as
 * the walk to the next one (LevelCrossing): its tile fills up as far as the
 * goal was reached, falls short and empties, it gets dark, and the sign says
 * how much was missing. Calm too: nothing flashes nor spins. Once per game; a
 * tap or a key skips it. BABEL's: BabelClimb, `lost`.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import { eraColor, levelWay } from "../../modes/arcade/landscape";
import { eraOf } from "../../modes/arcade/eras";
import type { RoundOutcome } from "../../modes/arcade/run";
import { sceneOf } from "../../scenes/scenes";
import { LevelTile } from "./ArcadeMap";
import { fmtNum } from "./ArcadeParts";
import CrossingLand from "./CrossingLand";
import { crossed } from "./crossed";

/** (they go with the ones in levelCrossing.scss, `.level-cross--failed`) */
const SHORT_MS = 1750;
const OVER_MS = 4000;

function Failed({ last, onDone }: { last: RoundOutcome; onDone: () => void }) {
  const { t } = useTranslation();
  const { level, letterPoints, goalPoints } = last;
  const [stage, setStage] = useState<"trying" | "short">("trying");
  const [{ w, h }] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  const era = eraOf(level);
  // (our own drawing: nothing in it comes from outside)
  const sky = useMemo(() => sceneOf(`era-${era}`).draw(w, h, `failed-${era}`), [era, w, h]);
  // (the way to the next one: the view stays on this one)
  const way = useMemo(() => levelWay(level + 1), [level]);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const ids = [
      setTimeout(() => setStage("short"), SHORT_MS),
      setTimeout(() => done.current(), OVER_MS),
    ];
    // (Enter would press the button under it, still unseen)
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) done.current();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      ids.forEach(clearTimeout);
      window.removeEventListener("keydown", onKey, true);
    };
  }, []);

  return createPortal(
    <div
      className={`level-cross level-cross--failed is-${stage}`}
      role="presentation"
      onClick={() => done.current()}
      style={
        {
          "--era": eraColor(era),
          "--ratio": way.ratio,
          "--from": `${-way.from}%`,
          "--to": `${-way.from}%`,
          "--half": `${-way.from}%`,
          "--total": `${OVER_MS}ms`,
          // (however close it was, it's seen that it didn't get there)
          "--short": `${(100 - Math.min(0.92, Math.max(0, letterPoints / Math.max(1, goalPoints))) * 100).toFixed(1)}%`,
        } as CSSProperties
      }
    >
      <svg
        className="level-cross__sky"
        viewBox={`0 0 ${w} ${h}`}
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        dangerouslySetInnerHTML={{ __html: sky }}
      />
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
      <div className="level-cross__sign" role="status">
        <b>{t("common.missing", { n: fmtNum(Math.max(1, goalPoints - letterPoints)) })}</b>
        <span>{t("arcade.failed.level", { level, points: fmtNum(letterPoints), goal: fmtNum(goalPoints) })}</span>
      </div>
    </div>,
    document.body,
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
