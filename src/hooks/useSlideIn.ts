import { useLayoutEffect, useRef } from "react";

interface Options {
  /** What slides in (inside the element; default: its children), one after
   *  another in document order */
  items?: string;
  /** What pops instead of sliding (a badge, a title) */
  pop?: string;
}

/**
 * Screens that change in place (the home: mode picker → a mode's menu,
 * joining, "Mi usuario", the ranking…): when `view` changes, what's inside
 * the element comes in like the BABEL screens between floors: from the right
 * going deeper (a higher `depth`), from the left coming back; badges pop.
 * Animated with the Web Animations API on the elements already there:
 * nothing is remounted, so forms and inner views keep their state.
 */
export default function useSlideIn<T extends HTMLElement>(
  view: string,
  depth: number,
  { items, pop }: Options = {},
) {
  const ref = useRef<T>(null);
  const prev = useRef({ view, depth });
  useLayoutEffect(() => {
    const before = prev.current;
    if (before.view === view) return;
    prev.current = { view, depth };
    const el = ref.current;
    if (!el || typeof el.animate !== "function") return;
    const from = depth >= before.depth ? "2.5rem" : "-2.5rem";
    const done = new WeakSet<Element>();
    let i = 0;
    const slide = (node: HTMLElement) => {
      if (done.has(node) || !node.offsetParent) return;
      done.add(node);
      node.animate(
        [
          { opacity: 0, translate: `${from} 0` },
          { opacity: 1, translate: "0 0" },
        ],
        {
          duration: 380,
          delay: Math.min(i++, 6) * 50,
          easing: "cubic-bezier(0.2, 0.8, 0.3, 1)",
          fill: "backwards",
        },
      );
    };
    const popIn = (node: HTMLElement) => {
      if (done.has(node)) return;
      done.add(node);
      node.animate(
        [
          { opacity: 0, scale: 0.5 },
          { opacity: 1, scale: 1.08, offset: 0.6 },
          { opacity: 1, scale: 1 },
        ],
        {
          duration: 420,
          delay: 60,
          easing: "cubic-bezier(0.3, 1.4, 0.5, 1)",
          fill: "backwards",
        },
      );
    };
    const run = () => {
      const nodes = items
        ? el.querySelectorAll<HTMLElement>(items)
        : (el.children as HTMLCollectionOf<HTMLElement>);
      for (const node of Array.from(nodes)) {
        if (node instanceof HTMLElement) slide(node);
      }
      if (pop) el.querySelectorAll<HTMLElement>(pop).forEach(popIn);
    };
    run();
    // What arrives a moment later (a screen loaded the first time it's
    // shown, data that comes in) comes in too, instead of just appearing
    const watch = new MutationObserver(run);
    watch.observe(el, { childList: true, subtree: true });
    const stop = window.setTimeout(() => watch.disconnect(), 700);
    return () => {
      window.clearTimeout(stop);
      watch.disconnect();
    };
  }, [view, depth, items, pop]);
  return ref;
}
