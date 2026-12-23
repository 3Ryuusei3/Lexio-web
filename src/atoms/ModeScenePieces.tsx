/** What the modes' drawings are made of (ModeScene, ModeSceneWide) */
import type { CSSProperties, ReactNode } from "react";

export const INK = "var(--clr-ink)";
export const CREAM = "var(--clr-cream)";
/** The mode's colour, a bit darker (home.scss) */
export const DIM = "var(--mode-dim)";
export const YELLOW = "var(--clr-accent-primary)";
export const CYAN = "var(--clr-win)";
export const PINK = "var(--clr-lose)";
export const round = { strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

type Move = "hop" | "skip" | "sway" | "turn" | "tilt";

/** A piece that moves, once, when the pointer is on the mode's tile or it's
 *  pressed (home.scss), around its own x, y (its children are drawn around
 *  0, 0). `after`: seconds it waits */
export function Moving({
  x,
  y,
  move,
  after = 0,
  children,
}: {
  x: number;
  y: number;
  move: Move;
  after?: number;
  children: ReactNode;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g
        className={`mode-scene__move mode-scene__move--${move}`}
        style={{ "--after": `${after}s` } as CSSProperties}
      >
        {children}
      </g>
    </g>
  );
}

/** A letter tile of the game, centred on x, y */
export function Tile({
  x = 0,
  y = 0,
  size,
  text,
  rotate = 0,
  fill = CREAM,
  ink = INK,
}: {
  x?: number;
  y?: number;
  size: number;
  text: string | number;
  rotate?: number;
  fill?: string;
  ink?: string;
}) {
  // (three figures: smaller, so they fit)
  const font = size * (String(text).length > 2 ? 0.42 : 0.56);
  const box = { x: -size / 2, width: size, height: size, rx: size * 0.24, stroke: INK, strokeWidth: 3 };
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate})`}>
      <rect {...box} y={-size / 2 + size * 0.09} fill={INK} />
      <rect {...box} y={-size / 2} fill={fill} />
      <text y={font * 0.36} textAnchor="middle" fontSize={font} fill={ink}>
        {text}
      </text>
    </g>
  );
}
