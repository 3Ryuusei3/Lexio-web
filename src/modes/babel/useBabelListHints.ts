import { useEffect, useMemo } from "react";

import useBabelStore from "../../store/useBabelStore";
import type { GiftHint } from "../../utils/giftHints";
import type { BabelFloorState } from "./useBabelFloor";

/**
 * BABEL on a game screen (host or player): the hints the word list shows
 * (Regalo inesperado's opened letters added; none with the whole list in the
 * fog, its "?" tiles) and its wrapped letters. It also publishes the words
 * with a shared letter for Peaje (useBabelFloor reads `hintedWords`; only
 * the host's own screen scores): every screen's letters, not Regalo
 * inesperado's, each screen's own
 */
export default function useBabelListHints(babel: BabelFloorState | undefined, hints: GiftHint[]) {
  const hintedKey = babel ? [...new Set(hints.map((h) => h.word))].sort().join(",") : "";
  const on = !!babel;
  useEffect(() => {
    if (!on) return;
    useBabelStore.setState({ hintedWords: hintedKey ? hintedKey.split(",") : [] });
  }, [on, hintedKey]);

  const hidden = !!babel?.hideWordLengths;
  const opened = babel?.openedGifts;
  const listHints = useMemo(
    () => (hidden ? undefined : opened?.length ? [...hints, ...opened] : hints),
    [hidden, opened, hints],
  );
  return { listHints, wrapped: hidden ? undefined : babel?.wrapped };
}
