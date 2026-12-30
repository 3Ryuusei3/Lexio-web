/**
 * INFINITO's map, on top of every screen between rounds: the levels in a
 * row over each era's landscape. A level passed fills up with its era's
 * colour (a star: perfect), the ones to come are dark, and each era's last
 * one (the threshold) is a vortex. The level just played fills up on the
 * walk to the next one (LevelCrossing); then the map has moved on.
 */
import { memo, useEffect, useLayoutEffect, useMemo, useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";

import useArcadeStore from "../../store/useArcadeStore";
import { usePageScene } from "../../store/usePageScene";
import { eraOf, isThreshold } from "../../modes/arcade/eras";
import {
  eraColor,
  eraOffColor,
  levelX,
  levelY,
  mapWindow,
  nearPath,
  farPath,
  landMarks,
  ridgePath,
  sceneGradient,
  sceneStops,
  signX,
  vortexArms,
  walkedPoints,
  wayPoints,
  type MapWindow,
  type SceneLayer,
} from "../../modes/arcade/landscape";
import PerfectStar from "../../atoms/PerfectStar";
import { crossed } from "./crossed";

type Mark = "next" | "lost" | "repeat" | "done";

const ARMS = vortexArms();
/** A threshold passed: the little tiles that fly out of it */
const BURST = 10;
/** The map moves on when the screen has been seen for a moment */
const MOVE_MS = 350;
const NONE: number[] = [];

export default function ArcadeMap({
  level,
  mark = "next",
}: {
  /** The level played, or the next one (mark "next") */
  level: number;
  mark?: Mark;
}) {
  const last = useArcadeStore((s) => s.last);
  const perfect = useArcadeStore((s) => s.run.perfectLevels) ?? NONE;
  // Done: still as it was played, until it fills up on the way to the next
  const pending = mark === "done" && !!last && !crossed.has(last);
  // Next: it starts where the screen before was, on the level played
  const [moving, setMoving] = useState(mark === "next" && level > 1);
  useEffect(() => {
    if (!moving) return;
    // (its sound, the walk's over it: LevelCrossing)
    const id = setTimeout(() => setMoving(false), MOVE_MS);
    return () => clearTimeout(id);
  }, [moving]);

  const at = moving ? level - 1 : level;
  // The page behind, on the same era as the map
  const era = eraOf(at);
  useLayoutEffect(() => {
    usePageScene.setState({ era });
    return () => usePageScene.setState({ era: null });
  }, [era]);
  const win = useMemo(() => mapWindow(level), [level]);
  // How far the run has got: the last level passed, or the one being played
  const reached = at;
  const stretch = mark === "next" && !moving && level > 1;
  return (
    <div className="arcade-map" aria-hidden="true">
      <div
        className="arcade-map__track"
        style={{ transform: `translateX(${(win.left - levelX(at)).toFixed(2)}em)` }}
      >
        {/* (the game's end tells nothing of the eras: the user) */}
        <Scene win={win} signs={mark !== "lost"} />
        {/* Ahead of the level: still night, and the way only dots; behind it,
            lit and a solid line */}
        <span
          className="arcade-map__night"
          style={{
            width: `${win.width.toFixed(2)}em`,
            transform: `translateX(${(levelX(reached) - win.left).toFixed(2)}em)`,
          }}
        />
        <svg className="arcade-map__walked" viewBox={`0 0 ${(win.width * 10).toFixed(1)} 100`} style={{ width: `${win.width.toFixed(2)}em` }}>
          <polyline points={walkedPoints(win, 0, reached - (stretch ? 1 : 0))} />
          {/* (moving on: the last stretch grows with the map) */}
          {stretch && (
            <polyline className="is-new" pathLength={1} points={walkedPoints(win, reached - 1, reached)} />
          )}
        </svg>
        {win.levels.map((l) => {
          const here = l === at;
          const failed = here && (mark === "lost" || mark === "repeat");
          const done = l < at || (here && (moving || (mark === "done" && !pending)));
          return (
            <LevelTile
              key={l}
              level={l}
              x={levelX(l) - win.left}
              state={failed ? "failed" : done ? "done" : here ? "now" : "off"}
              here={here}
              star={done && perfect.includes(l)}
            />
          );
        })}
      </div>
    </div>
  );
}

/** A level (also on the walk to the next one, LevelCrossing) */
export const LevelTile = memo(function LevelTile({
  level,
  x,
  y = levelY(level),
  state,
  here,
  filling = false,
  star,
}: {
  level: number;
  x: number;
  y?: number;
  state: "off" | "now" | "done" | "failed";
  /** The one the screen is about: bigger */
  here: boolean;
  /** Being filled right now (its jump and, a threshold, its burst) */
  filling?: boolean;
  star: boolean;
}) {
  const { t } = useTranslation();
  const era = eraOf(level);
  const vortex = isThreshold(level);
  return (
    <span
      className={`arcade-map__level is-${state} ${vortex ? "is-vortex" : ""} ${here ? "is-here" : ""} ${filling ? "is-filling" : ""}`}
      style={
        {
          left: `${x.toFixed(2)}em`,
          top: `${y.toFixed(2)}em`,
          "--era": eraColor(era),
          "--off": eraOffColor(era),
        } as CSSProperties
      }
      title={vortex ? t("arcade.threshold") : undefined}
    >
      {vortex &&
        filling &&
        Array.from({ length: BURST }, (_, i) => (
          <i key={i} className="arcade-map__bit" style={{ "--a": `${(360 / BURST) * i}deg` } as CSSProperties} />
        ))}
      <span className="arcade-map__tile">
        <span className="arcade-map__fill" />
        {vortex && (
          <svg className="arcade-map__spin" viewBox="0 0 100 100">
            <path d={ARMS} />
            <g>
              <rect x="80" y="25" width="7" height="7" rx="2" />
              <rect x="13" y="69" width="7" height="7" rx="2" />
              <rect x="33" y="9" width="6" height="6" rx="2" />
            </g>
          </svg>
        )}
        {/* (lost: in red, and always its number: with a ✕ instead you
            couldn't tell which level it was; asked for by the user) */}
        <b className={level > 99 ? "is-long" : ""}>{level}</b>
      </span>
      {star && <PerfectStar className="arcade-map__star" />}
    </span>
  );
});

/** Sky, far hills, ground, the way and each era's sign */
const Scene = memo(function Scene({ win, signs }: { win: MapWindow; signs: boolean }) {
  const { t } = useTranslation();
  const ridge = ridgePath(win);
  const width = `${win.width.toFixed(2)}em`;
  const units = win.width * 10;
  // (ids of their own: two maps can be on screen while one goes away)
  const id = `arcade-map-${win.eras[0]}`;
  const fill = (layer: SceneLayer) => (
    <linearGradient id={`${id}-${layer}`} gradientUnits="userSpaceOnUse" x1="0" x2={units} y1="0" y2="0">
      {sceneStops(win, layer).map(([x, c]) => (
        <stop key={x} offset={(x / win.width).toFixed(5)} stopColor={c} />
      ))}
    </linearGradient>
  );
  return (
    <>
      <span className="arcade-map__sky" style={{ width, background: sceneGradient(win, 0) }} />
      <span className="arcade-map__sky is-low" style={{ width, background: sceneGradient(win, 1) }} />
      <svg className="arcade-map__ground" style={{ width }} viewBox={`0 0 ${units.toFixed(1)} 100`} preserveAspectRatio="none">
        <defs>
          {fill(2)}
          {fill(3)}
        </defs>
        <path d={farPath(win)} fill={`url(#${id}-2)`} opacity="0.4" />
        <path className="arcade-map__ridge" d={ridge} fill={`url(#${id}-2)`} />
        {landMarks(win).map(({ kind, d }) => (
          <path key={kind + d} className={`arcade-map__${kind}`} d={d} />
        ))}
        <path d={nearPath(win)} fill={`url(#${id}-3)`} />
        <polyline className="arcade-map__way" points={wayPoints(win)} />
      </svg>
      {signs && win.eras.map((era) => (
        <span
          key={era}
          className="arcade-map__sign"
          style={{ left: `${(signX(era) - win.left).toFixed(2)}em`, "--era": eraColor(era) } as CSSProperties}
        >
          <b>{t("arcade.era", { era })}</b>
        </span>
      ))}
    </>
  );
});
