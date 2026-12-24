import type { ReactNode } from "react";

import type { GameModeId } from "../modes/types";

const stroke = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 3.2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

/** Each mode's symbol: thick, simple shapes like the cards' icons (24×24, in
 *  currentColor). The home's drawings carry them too (ModeScene) */
export const MODE_SHAPE: Partial<Record<GameModeId, ReactNode>> = {
  arcade: (
    <path
      {...stroke}
      d="M12 12c-2.2-3.1-3.9-4.6-6-4.6a4.6 4.6 0 0 0 0 9.2c2.1 0 3.8-1.5 6-4.6s3.9-4.6 6-4.6a4.6 4.6 0 0 1 0 9.2c-2.1 0-3.8-1.5-6-4.6z"
    />
  ),
  // INFINITO CLÁSICO: an empty hourglass (level after level, until the
  // clock beats you)
  infinite: (
    <path
      {...stroke}
      strokeWidth={3}
      d="M5 2.8h14M5 21.2h14M7 3v2.2C7 9 12 9.6 12 12s-5 3-5 6.8V21M17 3v2.2C17 9 12 9.6 12 12s5 3 5 6.8V21"
    />
  ),
  babel: <path {...stroke} fill="currentColor" d="M12 4 21 19.5H3z" />,
  // A stopwatch: the whole game against one clock
  sprint: (
    <>
      <circle {...stroke} strokeWidth={3} cx="12" cy="13.8" r="7.7" />
      <path {...stroke} strokeWidth={3} d="M9.8 2.3h4.4M12 2.8V6M19 5.4l1.3 1.3" />
      <path {...stroke} strokeWidth={2.8} d="M12 14V10.4" />
    </>
  ),
  // A party popper: four rays fanning out of its mouth (like the daily
  // sun's). Raised: its cone, the heavy part, rests where BABEL's triangle
  // does (lower, the whole icon looked out of line with the rest)
  fiesta: (
    <g transform="translate(0 -1.5)">
      <path {...stroke} strokeWidth={2.4} fill="currentColor" d="M2.6 21.4 6.4 11.4l6.2 6.2z" />
      <path
        {...stroke}
        strokeWidth={3}
        d="M16.4 14.8l4 .3M15.5 10.9l3.5-2M12.6 8.2l1.7-3.6M8.7 7.7l-.7-3.9"
      />
    </g>
  ),
  daily: (
    <>
      <circle cx="12" cy="12" r="4.6" fill="currentColor" />
      <path
        {...stroke}
        strokeWidth={3.2}
        d="M12 2.2v2.2M12 19.6v2.2M2.2 12h2.2M19.6 12h2.2M5.1 5.1l1.5 1.5M17.4 17.4l1.5 1.5M5.1 18.9l1.5-1.5M17.4 6.6l1.5-1.5"
      />
    </>
  ),
};

/** The same symbols as icons */
export const MODE_SYMBOL = Object.fromEntries(
  Object.entries(MODE_SHAPE).map(([mode, shape]) => [
    mode,
    <svg key={mode} viewBox="0 0 24 24" className="mode-icon">
      {shape}
    </svg>,
  ]),
) as Partial<Record<GameModeId, ReactNode>>;
