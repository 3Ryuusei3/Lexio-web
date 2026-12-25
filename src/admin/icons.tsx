/** The admin menu's icons (24×24 strokes, in currentColor) and each
 *  section's colour. The modes use the game's own symbols (ModeSymbol). */
import type { ReactNode } from "react";

import { MODE_SHAPE } from "../atoms/modeSymbols";
import type { GameModeId } from "../modes/types";

const PATHS: Record<string, string> = {
  summary: "M4 20V11M12 20V4M20 20v-6",
  visits: "M2.5 12C4.8 7.5 8 5.5 12 5.5s7.2 2 9.5 6.5c-2.3 4.5-5.5 6.5-9.5 6.5S4.8 16.5 2.5 12zM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
  usage: "M12 7v5l3.5 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
  players: "M15.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zM5 20c.6-3.6 3.4-5.5 7-5.5s6.4 1.9 7 5.5",
  games: "M8.5 6H21M8.5 12H21M8.5 18H21M3.5 6h.01M3.5 12h.01M3.5 18h.01",
  rooms: "M12 8.5a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM3 19c.4-3.2 2.7-5 6-5s5.6 1.8 6 5M16 5.800a3 3 0 0 1 0 5.400M18 14.500c1.7.7 2.7 2.2 3 4.5",
  requests: "M4 5h16v11H10l-5 4v-4H4z",
  words: "M5 19 11 5h2l6 14M7.5 14h9",
  rounds: "M20 11a8 8 0 1 0-2 6M20 4v7h-7",
  exits: "M14 4h5v16h-5M4 12h10M10 8l4 4-4 4",
  log: "M6 3h9l4 4v14H6zM9.5 11h6M9.5 15h6",
  player: "M15.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zM5 20c.6-3.6 3.4-5.5 7-5.5s6.4 1.9 7 5.5",
  game: "M4 4h7v7H4zM13 13h7v7h-7zM13 4h7v7h-7zM4 13h7v7H4z",
};

export const SECTION_COLORS: Record<string, string> = {
  summary: "#b197fc",
  visits: "#ffcc1f",
  usage: "#6cb8ff",
  players: "#63e6be",
  games: "#ffa8d8",
  rooms: "#ff8fab",
  requests: "#ffd43b",
  words: "#a9e34b",
  rounds: "#66d9e8",
  exits: "#ffa94d",
  log: "#c3b8dd",
  player: "#63e6be",
  game: "#ffa8d8",
};

export function SectionIcon({ name }: { name: string }) {
  return (
    <svg viewBox="0 0 24 24" className="adm-icon" aria-hidden="true">
      <path d={PATHS[name]} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** The mode's symbol, as in the game */
export function ModeSymbol({ mode }: { mode: string }): ReactNode {
  const shape = MODE_SHAPE[mode as GameModeId];
  return shape ? (
    <svg viewBox="0 0 24 24" className="adm-icon" aria-hidden="true">
      {shape}
    </svg>
  ) : null;
}
