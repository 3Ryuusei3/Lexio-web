import type { GameModeId } from "../modes/types";
import { CREAM, DIM, round } from "./ModeScenePieces";

/**
 * What a mode's drawing has behind it, up to the edges of its strip: the same
 * place as the page's background (scenes/scenes.ts), still and in tones of
 * the mode's colour (asked for by the user in December 2026: the waves, rays
 * and confetti that never stopped were distracting). Only the main pieces
 * move (`Moving`), and SPRINT's speed lines (the user wanted them back).
 */

/** The strip can be much wider than its drawing */
const LEFT = -700;
const RIGHT = 1100;

/** Low hills across the strip */
const hills = (y: number, high: number, step: number, offset: number) => {
  let d = `M${LEFT - step} 220V${y}`;
  for (let x = LEFT + offset - step; x < RIGHT; x += step) d += `Q${x + step / 2} ${y - high} ${x + step} ${y}`;
  return `${d}V220z`;
};
/** Path, colour strength */
type Ground = [string, number];
const DUNES: Ground[] = [
  [hills(74, 40, 420, 60), 0.24],
  [hills(104, 38, 520, -150), 0.34],
  [hills(134, 28, 360, 40), 0.5],
];
const DAWN: Ground[] = [
  [hills(118, 34, 420, -40), 0.4],
  [hills(144, 26, 520, 120), 0.65],
];
const LOW: Ground[] = [[hills(158, 22, 480, -60), 0.55]];

const Grounds = ({ of }: { of: Ground[] }) => (
  <>
    {of.map(([d, opacity]) => (
      <path key={opacity} d={d} fill={DIM} opacity={opacity} />
    ))}
  </>
);

/** A light, in two rings */
const Light = ({ x, y, r, fill, strength }: { x: number; y: number; r: number; fill: string; strength: number }) => (
  <>
    <circle cx={x} cy={y} r={r} fill={fill} opacity={strength} />
    <circle cx={x} cy={y} r={r * 0.68} fill={fill} opacity={strength * 1.2} />
  </>
);

const PEACH = "#ffc88f";
const CLOUD = "M0 26a14 14 0 0 1 26-6 11 11 0 0 1 20 6 9 9 0 0 1 0 17H4a9 9 0 0 1-4-17z";
/** x, y, size, strength */
const CLOUDS: [number, number, number, number][] = [
  [-150, 40, 1.2, 0.6],
  [300, 26, 1.1, 0.6],
  [440, 74, 1.3, 0.45],
];

/** SPRINT: speed lines (not the track: it was the same drawing as its page's
 *  background). y, length, seconds across, start, colour */
const STREAKS: [number, number, number, number, string][] = [
  [10, 90, 8.5, 1.1, DIM],
  [20, 60, 6.3, 4.2, CREAM],
  [31, 130, 10.1, 6.7, DIM],
  [42, 80, 7.1, 2.2, DIM],
  [53, 50, 5.6, 3.4, CREAM],
  [64, 120, 9, 0.3, DIM],
  [75, 70, 7, 5.6, DIM],
  [86, 110, 8.1, 3.1, CREAM],
  [97, 56, 5.9, 1.4, DIM],
  [108, 140, 9.8, 8.1, DIM],
  [119, 64, 6.4, 4.9, CREAM],
  [130, 100, 8.7, 2, DIM],
  [141, 76, 7.1, 6.3, DIM],
];

/** The party's lights, out of focus: x, y, size */
const LIGHTS: [number, number, number][] = [
  [-160, 40, 26],
  [-90, 112, 18],
  [-20, 28, 14],
  [338, 20, 12],
  [380, 44, 24],
  [430, 118, 17],
  [520, 60, 28],
];

export default function ModeSceneBack({ mode, wide }: { mode: GameModeId; wide: boolean }) {
  switch (mode) {
    case "arcade":
    case "infinite":
      return <Grounds of={DUNES} />;
    case "babel":
      return (
        <>
          <Light x={176} y={96} r={118} fill={PEACH} strength={0.28} />
          {CLOUDS.map(([x, y, size, opacity]) => (
            <path key={x} d={CLOUD} transform={`translate(${x} ${y}) scale(${size})`} fill={PEACH} opacity={opacity} />
          ))}
          <Grounds of={LOW} />
        </>
      );
    case "sprint":
      // (its menu's: they run across the strip, two on each line, half a
      // turn apart. Its tile has two lines of its own, see Stopwatch)
      if (!wide) return null;
      return STREAKS.flatMap(([y, length, every, from, colour]) =>
        [0, every / 2].map((later) => (
          <g key={`${y}-${later}`} transform={`translate(620 ${y})`}>
            <path
              {...round}
              className="scene-streak"
              style={{ animationDuration: `${every}s`, animationDelay: `${-(from + later)}s` }}
              d={`M0 0h${length}`}
              stroke={colour}
              strokeWidth="5"
            />
          </g>
        )),
      );
    case "daily":
      return (
        <>
          <Light x={172} y={92} r={150} fill={CREAM} strength={0.16} />
          <Grounds of={DAWN} />
        </>
      );
    case "fiesta":
      return (
        <>
          <path d="M-120 170L20-10H190ZM464 170L150-10H324Z" fill={CREAM} opacity="0.16" />
          {LIGHTS.map(([x, y, r]) => (
            <circle key={x} cx={x} cy={y} r={r} fill={CREAM} opacity="0.2" />
          ))}
        </>
      );
    default:
      return null;
  }
}
