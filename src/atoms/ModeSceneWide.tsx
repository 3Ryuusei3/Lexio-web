import type { CSSProperties, ReactNode } from "react";

import type { GameModeId } from "../modes/types";
import { CREAM, CYAN, DIM, INK, YELLOW, round } from "./ModeScenePieces";

/**
 * In its own menu, a mode's strip is much wider than its drawing: what the drawing has behind it (waves, clouds, speed lines, rays,
 * confetti) goes on to the edges and keeps moving (`Alive`, home.scss).
 * Only that: no new things around it (asked for by the user).
 */

type Loop = "drift" | "bob" | "spin" | "waves" | "streak" | "fall" | "beat" | "fill";

/** A piece that never stops, around its own x, y. `every`: seconds a turn;
 *  `from`: how far into it starts */
export function Alive({
  x = 0,
  y = 0,
  loop,
  every,
  from = 0,
  style,
  children,
}: {
  x?: number;
  y?: number;
  loop: Loop;
  every: number;
  from?: number;
  style?: Record<string, string | number>;
  children: ReactNode;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g
        className={`scene-loop scene-loop--${loop}`}
        style={{ animationDuration: `${every}s`, animationDelay: `${-from}s`, ...style } as CSSProperties}
      >
        {children}
      </g>
    </g>
  );
}

// ── INFINITO: waves going by without end ──────────────────────────────────
/** A row of waves 160 wide each (they move one, and start again: home.scss) */
const waves = (y: number, high: number) =>
  `M-420 200V${y}${`q40-${high} 80 0t80 0`.repeat(8)}V200z`;
/** y, height, seconds a wave, colour strength */
const WAVES: [number, number, number, number][] = [
  [62, 44, 9, 0.28],
  [92, 34, 6.5, 0.38],
  [124, 24, 4.5, 0.5],
];

// ── BABEL: clouds drifting ────────────────────────────────────────────────
const CLOUD = "M0 26a14 14 0 0 1 26-6 11 11 0 0 1 20 6 9 9 0 0 1 0 17H4a9 9 0 0 1-4-17z";

/** x, y, size, seconds across */
const CLOUDS: [number, number, number, number][] = [
  [-168, 14, 0.8, 9],
  [-112, 78, 1.15, 12],
  [-30, 2, 0.9, 10],
  [28, 50, 1.1, 13],
  [262, 14, 1, 11],
  [296, 80, 1.1, 9.5],
  [382, 34, 1.25, 12.5],
  [452, 92, 0.9, 10],
  [494, 8, 0.9, 11.5],
];

// ── SPRINT: speed lines ───────────────────────────────────────────────────
/** y, length, seconds across, start, colour */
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

// ── RETO DIARIO: the sun's rays, turning ──────────────────────────────────
const RAYS = Array.from({ length: 14 }, (_, i) => {
  const [a, b] = [i / 14, (i + 0.5) / 14].map((n) => n * 2 * Math.PI);
  const at = (n: number) => `${(Math.cos(n) * 560).toFixed(1)} ${(Math.sin(n) * 560).toFixed(1)}`;
  return `M0 0L${at(a)}L${at(b)}z`;
}).join("");

// ── FIESTA: the confetti falls ────────────────────────────────────────────
const PARTY = [YELLOW, CREAM, CYAN];

/** What fills the strip behind a mode's drawing */
export default function SceneAround({ mode }: { mode: GameModeId }) {
  switch (mode) {
    case "arcade":
    case "infinite":
      return WAVES.map(([y, high, every, opacity]) => (
        <Alive key={y} loop="waves" every={every}>
          <path d={waves(y, high)} fill={DIM} opacity={opacity} />
        </Alive>
      ));
    case "babel":
      return CLOUDS.map(([x, y, size, every], i) => (
        <Alive key={x} x={x} y={y} loop="drift" every={every} from={i * 4}>
          <path d={CLOUD} transform={`scale(${size})`} fill="#ffc88f" />
        </Alive>
      ));
    case "sprint":
      // (two on each line, half a turn apart)
      return STREAKS.flatMap(([y, length, every, from, colour]) =>
        [0, every / 2].map((later) => (
          <Alive key={`${y}-${later}`} x={620} y={y} loop="streak" every={every} from={from + later}>
            <path {...round} d={`M0 0h${length}`} stroke={colour} strokeWidth="5" />
          </Alive>
        )),
      );
    case "daily":
      return (
        <Alive x={172} y={82} loop="spin" every={60}>
          <path d={RAYS} fill={DIM} opacity="0.5" />
        </Alive>
      );
    case "fiesta":
      // (places and speeds by its number: the same each time)
      return Array.from({ length: 44 }, (_, i) => {
        const every = 3.2 + ((i * 7) % 11) * 0.24;
        return (
          <Alive key={i} x={-196 + ((i * 137) % 740)} loop="fall" every={every} from={(i * 1.37) % every}>
            <rect
              x="-7.5"
              y="-4.5"
              width="15"
              height="9"
              rx="3"
              fill={PARTY[i % PARTY.length]}
              stroke={INK}
              strokeWidth="2.4"
            />
          </Alive>
        );
      });
    default:
      return null;
  }
}
