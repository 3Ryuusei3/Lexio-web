import { useEffect } from "react";

import { useIsStage } from "../store/useStageStore";
import useMobileLayout from "./useMobileLayout";

/** Never smaller than this share of the normal size */
const MIN_FIT = 0.62;
/** Room left under the box (px) */
const BOTTOM_GAP = 12;

/** Room inside a box its content doesn't use: a box taller than what it
 *  holds (a min-height), or content pushed apart (an input at the bottom) */
function spareIn(box: HTMLElement): number {
  const cs = getComputedStyle(box);
  const inner = box.clientHeight - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0);
  const column = cs.display.includes("flex") ? cs.flexDirection.startsWith("column") : true;
  if (!column) return 0;
  const gap = parseFloat(cs.rowGap) || 0;
  let used = 0;
  let n = 0;
  for (const child of Array.from(box.children) as HTMLElement[]) {
    const ccs = getComputedStyle(child);
    if (ccs.position === "absolute" || ccs.position === "fixed" || child.offsetHeight === 0) continue;
    // (margins left out: an auto one reads as the room it fills)
    used += child.offsetHeight;
    n++;
  }
  return n ? Math.max(0, inner - used - gap * (n - 1)) : 0;
}

/**
 * Desktop game screens never scroll (BABEL's screens between floors do,
 * when they don't fit). Two steps, measured on the page:
 *
 * 1. The board: everything on screen but the word list (HUD, letters, input,
 *    chips…) goes in `--board-reserve`, so its tiles take exactly the height
 *    left (index.scss). The fixed guess it had fell short whenever the HUD
 *    had more on it.
 * 2. Anything that still doesn't fit (the lobby between levels, a board at
 *    its smallest tiles): the whole scale shrinks a little (`--screen-fit`
 *    on the root font-size; every size is in rem, so it all shrinks
 *    together), and grows back when there is room again.
 *
 * Phones have their own layout, and a main screen (stage) its own scale.
 */
export default function useFitScreen() {
  const isMobile = useMobileLayout();
  const stage = useIsStage();
  useEffect(() => {
    if (isMobile || stage) return;
    const root = document.documentElement;
    let fit = 1;
    let raf = 0;
    let watched: Element | null = null;
    // The screen's box: a new one (game → lobby…) starts again at full size
    let panelSeen: Element | null = null;
    // Shrinking and growing over and over: only shrink until the window changes
    let flips: number[] = [];
    let growLocked = false;

    const content = () =>
      document.querySelector<HTMLElement>("main > .container") ?? document.querySelector<HTMLElement>("main");

    // One pass; true when it changed something that needs measuring again
    let flipped = false;
    const step = (): boolean => {
      const box = content();
      if (!box) return false;
      if (box !== watched) watch(box);
      const main = box.closest("main");
      const pad = main ? parseFloat(getComputedStyle(main).paddingBottom) || 0 : 0;
      const avail = window.innerHeight - BOTTOM_GAP;
      const total = box.getBoundingClientRect().bottom + window.scrollY + pad;
      const screenBox = box.querySelector<HTMLElement>(".game__container");
      if (screenBox !== panelSeen) {
        panelSeen = screenBox;
        growLocked = false;
        flips = [];
        if (fit !== 1) {
          fit = 1;
          root.style.setProperty("--screen-fit", "1");
          return true;
        }
      }
      // Boxes that fill the screen: what's around them (logo, HUD, margins)
      if (screenBox) {
        const chrome = Math.max(0, Math.round(total - screenBox.offsetHeight + BOTTOM_GAP));
        const prevChrome = parseFloat(root.style.getPropertyValue("--page-chrome")) || 0;
        if (Math.abs(prevChrome - chrome) > 2) {
          root.style.setProperty("--page-chrome", `${chrome}px`);
          return true;
        }
      }

      // 1. The board's tiles: the height left once the rest is in (the box's
      // own spare room, when it is taller than what it holds, isn't "the rest")
      const list = box.querySelector<HTMLElement>(".game__container .wordlist:not(.wordlist--names)");
      if (list) {
        const panel = list.closest<HTMLElement>(".game__container");
        const reserve = Math.max(0, Math.round(total - (panel ? spareIn(panel) : 0) - list.offsetHeight + BOTTOM_GAP));
        const prev = parseFloat(root.style.getPropertyValue("--board-reserve")) || 0;
        if (Math.abs(prev - reserve) > 2) {
          root.style.setProperty("--board-reserve", `${reserve}px`);
          // (the tiles change: measure again once they have)
          return true;
        }
      } else root.style.removeProperty("--board-reserve");

      // 2. The whole scale (not on BABEL's screens between floors: a long
      // score or summary scrolls the page at full size instead of shrinking)
      let next = fit;
      if (screenBox?.classList.contains("babel-screen")) next = 1;
      else if (total > avail + 1) next = Math.max(MIN_FIT, (fit * avail) / total);
      else if (!growLocked && fit < 1 && total < avail * 0.9) next = Math.min(1, (fit * avail * 0.97) / total);
      if (Math.abs(next - fit) < 0.005) return false;
      if (!flipped) {
        flipped = true;
        const now = Date.now();
        flips = [...flips.filter((t) => now - t < 3000), now];
        if (flips.length > 6) growLocked = true;
      }
      fit = next;
      root.style.setProperty("--screen-fit", fit.toFixed(3));
      return true;
    };
    // Every pass in the same frame (reading the layout makes the browser lay
    // the page out again at once): a new screen is painted at its final size
    // the first time, not at full size first and shrunk a frame later
    const measure = () => {
      raf = 0;
      flipped = false;
      for (let i = 0; i < 6 && step(); i++);
    };
    function schedule() {
      if (!raf) raf = requestAnimationFrame(measure);
    }

    const ro = new ResizeObserver(schedule);
    function watch(box: Element) {
      ro.disconnect();
      watched = box;
      ro.observe(box);
      // …and what sits around it in the page (the logo comes in growing:
      // the box's size doesn't change meanwhile, only where it starts, and
      // its min-height was left measured without the logo for a second)
      const main = box.closest("main");
      if (main) for (const el of Array.from(main.children)) if (el !== box) ro.observe(el);
    }
    // Screens come and go inside the page (game, lobby…): measure again
    const mo = new MutationObserver(schedule);
    mo.observe(document.body, { childList: true, subtree: true });
    // A new window size: from full size again (a box that fills the screen
    // never shows the room it would have to grow)
    const onResize = () => {
      growLocked = false;
      flips = [];
      if (fit !== 1) {
        fit = 1;
        root.style.setProperty("--screen-fit", "1");
      }
      schedule();
    };
    window.addEventListener("resize", onResize);
    schedule();
    return () => {
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener("resize", onResize);
      if (raf) cancelAnimationFrame(raf);
      root.style.removeProperty("--screen-fit");
      root.style.removeProperty("--board-reserve");
      root.style.removeProperty("--page-chrome");
    };
  }, [isMobile, stage]);
}
