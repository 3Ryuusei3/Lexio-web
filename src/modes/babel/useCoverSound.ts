import { useEffect } from "react";

import useBabelStore from "../../store/useBabelStore";
import { preloadSfx, sfx } from "../../utils/sfx";
import { useClimbing } from "./climbing";

/** How long the awning and the curtains stay closed (babel.scss, 30 % of 1,8 s) */
const CLOSED_MS = 540;
const CHECK_MS = 50;

/** The stops whose cover was already heard (looked at again: in silence) */
const heard = new Set<string>();

/** The shop's awning or the event's curtains, heard as they open: like them,
 *  it waits for the tower's animation and for a window over the screen */
export default function useCoverSound(name: "awning" | "curtain") {
  useEffect(() => {
    const { startedAt, floor } = useBabelStore.getState();
    const key = `${startedAt}:${floor}:${name}`;
    if (heard.has(key)) return;
    preloadSfx(name);
    let left = CLOSED_MS;
    const id = setInterval(() => {
      if (useClimbing.getState().on || document.querySelector(".modal.open")) return;
      left -= CHECK_MS;
      if (left > 0) return;
      clearInterval(id);
      heard.add(key);
      sfx(name, { volume: 0.6 });
    }, CHECK_MS);
    return () => clearInterval(id);
  }, [name]);
}
