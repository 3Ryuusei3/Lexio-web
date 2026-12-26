import { create } from "zustand";

import type { SceneId } from "../scenes/scenes";
import type { GameModeId } from "../modes/types";

/**
 * What the page's illustration cannot tell from the game's store: the mode
 * whose menu is open on the home, and the era INFINITO's map is on (between
 * rounds the level is already the next one).
 */
export const usePageScene = create<{ menu: GameModeId | null; era: number | null }>()(() => ({ menu: null, era: null }));

export const modeScene = (mode: GameModeId, era = 1): SceneId =>
  mode === "arcade" ? `era-${era}` : mode === "infinite" || mode === "relampago" ? "classic" : mode;
