import { useEffect, type RefObject } from "react";

/** From one mode's turn to the next one's */
const TURN_MS = 2200;
/** The longest drawing's movement (INFINITO's tiles, one after another) */
const MOVE_MS = 1300;

/**
 * A list of modes with their drawings: they move by themselves, one at a
 * time and in order (the same movement as on hover, `is-lively` in
 * home.scss). Hovering or tapping one moves it, and the turn goes on from
 * there. Only short, finished animations: nothing runs in between.
 */
export default function useLivelyScenes(listRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const tiles = () =>
      [...list.children].filter((el) => el.querySelector(".mode-scene") && !el.querySelector("button:disabled"));
    let last: Element | null = null;
    let timer = 0;
    let rest = 0;
    const clear = () => {
      window.clearTimeout(rest);
      last?.classList.remove("is-lively");
    };
    const wait = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(turn, TURN_MS);
    };
    function turn() {
      wait();
      if (document.hidden) return;
      const all = tiles();
      if (!all.length) return;
      clear();
      last = all[(all.indexOf(last as Element) + 1) % all.length];
      last.classList.add("is-lively");
      // (off once done, so hovering it moves it again)
      rest = window.setTimeout(clear, MOVE_MS);
    }
    const onOver = (e: PointerEvent) => {
      const tile = tiles().find((el) => el.contains(e.target as Node));
      if (!tile) return;
      const from = e.relatedTarget as Node | null;
      if (from && tile.contains(from)) return;
      if (tile !== last) clear();
      last = tile;
      wait();
    };
    list.addEventListener("pointerover", onOver);
    wait();
    return () => {
      list.removeEventListener("pointerover", onOver);
      window.clearTimeout(timer);
      clear();
    };
  }, [listRef]);
}
