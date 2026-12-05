import { useLayoutEffect } from "react";

/** How many mounted components want each class (two screens can overlap
 *  for a moment, e.g. the countdown and the game) */
const counts = new Map<string, number>();

/**
 * Puts a class on <html> and <body> while the component is mounted (and
 * `on`). For page-wide styles that depend on something deep in the page:
 * `html:has(.thing)` made the browser check the whole page on changes during
 * play, and older browsers (iOS < 15.4) don't know :has at all.
 * (A layout effect: the class is there in the same frame as the element.)
 */
export default function useRootClass(name: string, on = true) {
  useLayoutEffect(() => {
    if (!on) return;
    const roots = [document.documentElement, document.body];
    counts.set(name, (counts.get(name) ?? 0) + 1);
    roots.forEach((el) => el.classList.add(name));
    return () => {
      const left = (counts.get(name) ?? 1) - 1;
      counts.set(name, left);
      if (left <= 0) roots.forEach((el) => el.classList.remove(name));
    };
  }, [name, on]);
}
