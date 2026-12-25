/**
 * Admin, DÓNDE SE DEJA: how solo games end and what happens between rounds
 * (admin_game_info's `games`, their games.data.info).
 *
 *   modes    by mode: games, left %, saved to go on later, page closed
 *            (still open, but nobody came back), hidden page
 *   exits    where games are left: the screen, and the level / floor
 *   screens  time on each screen between rounds (a visit, on average)
 */
import type { GameInfo } from "../services/gameHistory";
import { median } from "./roundInsights";

export interface GameInfoRow {
  mode: string;
  diff: string;
  state: "playing" | "finished" | "abandoned";
  level: number | null;
  rounds: number | null;
  ms: number | null;
  info: GameInfo | null;
  /** Nothing has moved in it for hours */
  still?: boolean;
}

export interface ModeExit {
  mode: string;
  games: number;
  finished: number;
  left: number;
  /** Saved with GUARDAR Y SALIR (and not ended since) */
  saved: number;
  /** The page was closed and the game waits, or was closed by the server */
  closed: number;
  /** Left during a round, and how far into it (median s) */
  leftInRound: number;
  leftRoundSec: number | null;
  /** Games with the page hidden a while, and the median share of the game */
  hiddenGames: number;
  hiddenShare: number | null;
}

export interface ExitsInsights {
  modes: ModeExit[];
  /** mode|screen → games left there */
  exits: { mode: string; screen: string; games: number }[];
  /** mode|level → games left there */
  levels: { mode: string; level: number; games: number }[];
  screens: { mode: string; screen: string; visits: number; avgSec: number }[];
}

export function computeExits(rows: GameInfoRow[]): ExitsInsights {
  const modes = new Map<string, ModeExit & { roundSecs: number[]; shares: number[] }>();
  const exits = new Map<string, number>();
  const levels = new Map<string, number>();
  const screens = new Map<string, { visits: number; ms: number }>();

  for (const g of rows) {
    const info = g.info ?? {};
    const m = modes.get(g.mode) ?? {
      mode: g.mode, games: 0, finished: 0, left: 0, saved: 0, closed: 0, leftInRound: 0, leftRoundSec: null,
      hiddenGames: 0, hiddenShare: null, roundSecs: [], shares: [],
    };
    m.games += 1;
    const exit = info.exit;
    const leaves = (screen: string) => exits.set(`${g.mode}|${screen}`, (exits.get(`${g.mode}|${screen}`) ?? 0) + 1);
    if (exit?.away && (g.state === "abandoned" || (g.state === "playing" && g.still))) m.closed += 1;
    if (g.state === "finished") m.finished += 1;
    else if (g.state === "abandoned") {
      m.left += 1;
      leaves(exit?.screen ?? "?");
      const level = exit?.level ?? g.level ?? 0;
      levels.set(`${g.mode}|${level}`, (levels.get(`${g.mode}|${level}`) ?? 0) + 1);
      if (typeof exit?.roundMs === "number") {
        m.leftInRound += 1;
        m.roundSecs.push(exit.roundMs / 1000);
      }
    } else if (exit?.screen === "saved") m.saved += 1;
    else if (exit?.away && g.still) leaves(exit.screen);
    if (info.hiddenMs) {
      m.hiddenGames += 1;
      if (g.ms) m.shares.push(Math.min(1, info.hiddenMs / g.ms));
    }
    for (const [screen, [visits, ms]] of Object.entries(info.screens ?? {})) {
      const k = `${g.mode}|${screen}`;
      const s = screens.get(k) ?? { visits: 0, ms: 0 };
      s.visits += visits;
      s.ms += ms;
      screens.set(k, s);
    }
    modes.set(g.mode, m);
  }

  const split = (k: string) => {
    const i = k.lastIndexOf("|");
    return [k.slice(0, i), k.slice(i + 1)] as const;
  };
  return {
    modes: [...modes.values()].map(({ roundSecs, shares, ...m }) => ({
      ...m,
      leftRoundSec: median(roundSecs),
      hiddenShare: median(shares),
    })),
    exits: [...exits.entries()].map(([k, games]) => {
      const [mode, screen] = split(k);
      return { mode, screen, games };
    }),
    levels: [...levels.entries()].map(([k, games]) => {
      const [mode, level] = split(k);
      return { mode, level: Number(level), games };
    }),
    screens: [...screens.entries()].map(([k, s]) => {
      const [mode, screen] = split(k);
      return { mode, screen, visits: s.visits, avgSec: s.visits ? s.ms / s.visits / 1000 : 0 };
    }),
  };
}
