/**
 * Desktop, between rounds (INFINITO, CLÁSICO, BABEL): the keyboard moves
 * through the screens. Enter presses the screen's main button (next screen,
 * start the level…); → goes forward and ← back between the screens that
 * have arrows (BABEL's review, INFINITO's points ⟷ summary).
 *
 * It presses the buttons on screen rather than knowing each screen: the
 * main one is a `.babel-climb-btn` (or a card's / the shop's confirm, or a
 * `[data-key-next]`), the arrows `.babel-nav-arrow--back/--fwd` and
 * `.arcade-actions__back`. Nothing happens while typing, with a window open
 * or on phones.
 */
import { useEffect } from "react";

import useMobileLayout from "./useMobileLayout";

const NEXT = [
  "[data-key-next]",
  ".babel-climb-btn:not(.babel-climb-btn--input)",
  ".babel-choice__confirm",
  ".babel-shop__leave",
];
const BACK = [".babel-nav-arrow--back", ".arcade-actions__back", "[data-key-back]"];
const FWD = [".babel-nav-arrow--fwd"];

function usable(el: Element | null): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  if ((el as HTMLButtonElement).disabled || el.classList.contains("button-disabled")) return false;
  if (el.classList.contains("is-empty")) return false;
  return el.offsetParent !== null || el.getClientRects().length > 0;
}

function find(selectors: string[]): HTMLElement | null {
  for (const sel of selectors) {
    const el = Array.from(document.querySelectorAll(sel)).find(usable);
    if (el) return el as HTMLElement;
  }
  return null;
}

export default function useLobbyKeys(active: boolean) {
  const mobile = useMobileLayout();
  useEffect(() => {
    if (!active || mobile) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) return;
      // A window or "cómo se juega" open: the keys are theirs
      if (document.querySelector(".modal.open, .ob, .ob-cover")) return;
      let el: HTMLElement | null = null;
      if (e.key === "Enter") {
        // (a focused button already answers Enter by itself)
        if (tag === "BUTTON" || tag === "A") return;
        el = find(NEXT);
      } else if (e.key === "ArrowRight") el = find(FWD) ?? find(NEXT);
      else if (e.key === "ArrowLeft") el = find(BACK);
      if (!el) return;
      e.preventDefault();
      el.click();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, mobile]);
}
