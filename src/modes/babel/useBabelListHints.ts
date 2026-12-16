import { useMemo } from "react";

import type { GiftHint } from "../../utils/giftHints";
import type { BabelFloorState } from "./useBabelFloor";

/**
 * BABEL on a game screen (host or player): the hints the word list shows
 * (Regalo inesperado's opened letters added; none with the whole list in the
 * fog, its "?" tiles) and its wrapped letters
 */
export default function useBabelListHints(babel: BabelFloorState | undefined, hints: GiftHint[]) {
  const hidden = !!babel?.hideWordLengths;
  const opened = babel?.openedGifts;
  const listHints = useMemo(
    () => (hidden ? undefined : opened?.length ? [...hints, ...opened] : hints),
    [hidden, opened, hints],
  );
  return { listHints, wrapped: hidden ? undefined : babel?.wrapped };
}
