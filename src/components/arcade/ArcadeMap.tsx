/**
 * INFINITO's map, on top of every screen between rounds: the levels in a
 * row over each era's landscape. A level passed fills up with its era's
 * colour (a star: perfect), the ones to come are dark, and each era's last
 * one (the threshold) is a vortex. On the points screen the level just
 * played fills up; on the next one the map moves on to the level to come.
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
import type { RoundOutcome } from "../../modes/arcade/run";
import { sfx } from "../../utils/sfx";

type Mark = "next" | "lost" | "repeat" | "done";

const ARMS = vortexArms();
const STAR =
  "M0 -25L7.3 -9.6L24 -7.6L11.6 3.9L14.8 20.4L0 12.4L-14.8 20.4L-11.6 3.9L-24 -7.6L-7.3 -9.6Z";
/** A threshold passed: the little tiles that fly out of it */
const BURST = 10;
/** The level played fills up once the screen has settled */
const FILL_MS = 500;
/** The map moves on when the screen has been seen for a moment */
const MOVE_MS = 350;
const NONE: number[] = [];

/** The rounds whose level has already filled up (not again on coming back) */
const filled = new WeakSet<RoundOutcome>();
/** …and the ones whose step along the map was already heard */
const walked = new WeakSet<RoundOutcome>();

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
  // Done: still as it was played, then filled
  const [pending, setPending] = useState(() => mark === "done" && !!last && !filled.has(last));
  const [fresh] = useState(pending);
  useEffect(() => {
    if (!pending || !last) return;
    const id = setTimeout(() => {
      filled.add(last);
      setPending(false);
      // (under the round's fanfare, which is still playing)
      sfx(isThreshold(level) ? "vortex" : "levelFill", { volume: 0.45 });
    }, FILL_MS);
    return () => clearTimeout(id);
  }, [pending, last, level]);
  // Next: it starts where the screen before was, on the level played
  const [moving, setMoving] = useState(mark === "next" && level > 1);
  useEffect(() => {
    if (!moving) return;
    const id = setTimeout(() => {
      setMoving(false);
      // (only the first time: the arrows come back here)
      if (last && !walked.has(last)) sfx("mapWalk", { volume: 0.45 });
      if (last) walked.add(last);
    }, MOVE_MS);
    return () => clearTimeout(id);
  }, [moving, last]);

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
        <Scene win={win} />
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
              filling={here && fresh && done}
              star={done && perfect.includes(l)}
            />
          );
        })}
      </div>
    </div>
  );
}

const LevelTile = memo(function LevelTile({
  level,
  x,
  state,
  here,
  filling,
  star,
}: {
  level: number;
  x: number;
  state: "off" | "now" | "done" | "failed";
  /** The one the screen is about: bigger */
  here: boolean;
  /** Being filled right now (its jump and, a threshold, its burst) */
  filling: boolean;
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
          top: `${levelY(level)}em`,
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
        <b className={level > 99 ? "is-long" : ""}>{state === "failed" ? "✕" : level}</b>
      </span>
      {star && (
        <svg className="arcade-map__star" viewBox="-32 -32 64 64">
          <path d={STAR} />
        </svg>
      )}
    </span>
  );
});

/** Sky, far hills, ground, the way and each era's sign */
const Scene = memo(function Scene({ win }: { win: MapWindow }) {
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
        <path className="arcade-map__far" d={farHills(units)} />
        <path className="arcade-map__ridge" d={ridge} fill={`url(#${id}-2)`} />
        {landMarks(win).map(({ kind, d }) => (
          <path key={kind + d} className={`arcade-map__${kind}`} d={d} />
        ))}
        <path d={ridge} transform="translate(0 17)" fill={`url(#${id}-3)`} />
        <polyline className="arcade-map__way" points={wayPoints(win)} />
      </svg>
      {win.eras.map((era) => (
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

const farHills = (units: number) =>
  Array.from({ length: Math.ceil(units / 70) + 1 }, (_, i) => {
    const x = i * 70 - 40;
    return `M${x} 100Q${x + 35} ${i % 2 ? 34 : 44} ${x + 76} 100Z`;
  }).join("");
