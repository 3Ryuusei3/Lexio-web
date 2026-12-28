/**
 * BABEL, letters shown for free: which come wrapped as a present (how many
 * there are, fewer the more people play: ../groupGoal). In a room a present is everybody's: any
 * player's tap, on any screen, takes one layer off for all of them.
 */
import type { Hint } from "../arcade/lexio";
import { seeded } from "../../utils/giftHints";

/** The share of letters wrapped three times and twice (the rest, once) */
const TRIPLE_SHARE = 0.15;
const DOUBLE_SHARE = 0.3;
/** Rooms, with Regalo inesperado (never without its card): the share of the
 *  hints received that come wrapped */
export const WRAPPED_HINTS_SHARE = 0.4;
/** From this many players on, never a present a single tap opens */
const GROUP_LAYERS_FROM = 3;

export const giftKey = (h: Hint) => `${h.word}:${h.index}`;

/** Regalo inesperado: taps a wrapped letter takes (drawn from its place, so
 *  every screen says the same) */
export function giftLayers(key: string, players = 1): number {
  const r = seeded(`wrap:${key}`)();
  const layers = r < TRIPLE_SHARE ? 3 : r < TRIPLE_SHARE + DOUBLE_SHARE ? 2 : 1;
  return players >= GROUP_LAYERS_FROM ? Math.max(2, layers) : layers;
}

/** Rooms: the layers of a hint received while playing (0: not wrapped) */
export const hintLayers = (key: string, players: number): number =>
  seeded(`hint-wrap:${key}`)() < WRAPPED_HINTS_SHARE ? giftLayers(key, players) : 0;

/** `taps`: given so far (it hops with each one) */
export type WrappedHint = Hint & { left: number; taps: number };

/** Hints told apart: the ones to see and the ones still wrapped */
export function splitWrapped(
  hints: Hint[],
  layers: (key: string) => number,
  taps: Record<string, number>,
): { open: Hint[]; wrapped: WrappedHint[] } {
  const open: Hint[] = [];
  const wrapped: WrappedHint[] = [];
  for (const h of hints) {
    const key = giftKey(h);
    const given = taps[key] ?? 0;
    const left = layers(key) - given;
    if (left > 0) wrapped.push({ ...h, left, taps: given });
    else open.push(h);
  }
  return { open, wrapped };
}
