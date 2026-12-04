import { useEffect } from "react";

import { eraOf, isInfiniteEra } from "../modes/arcade/eras";
import useGameStore from "../store/useGameStore";

const SCREENS = ["loading", "game", "lobby", "lost"];

/**
 * INFINITO arcade: every era tints the page's background (data-arcade-era on
 * <html>, the styles do the rest). Between rounds the level is already the
 * next one, so the antesala shows the coming era's tone.
 */
export default function useArcadeEraTone() {
  const gameMode = useGameStore((s) => s.gameMode);
  const mode = useGameStore((s) => s.mode);
  const level = useGameStore((s) => s.level);
  const era = gameMode === "arcade" && SCREENS.includes(mode) ? eraOf(level) : null;
  const tone = era === null ? null : isInfiniteEra(era) ? "inf" : String(era);
  useEffect(() => {
    const root = document.documentElement;
    if (tone) root.dataset.arcadeEra = tone;
    else delete root.dataset.arcadeEra;
  }, [tone]);
  useEffect(() => () => void delete document.documentElement.dataset.arcadeEra, []);
}
