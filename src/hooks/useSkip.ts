import { useEffect, useRef } from "react";

/**
 * A full-screen moment that passes by itself (the walk between levels, a
 * level lost, SPRINT's run…): any key skips it, and doesn't reach the page
 * (Enter would press the button under it, still unseen). Returns what ends
 * it, always the latest `onDone`: for its own timer and for a tap.
 */
export default function useSkip(onDone: () => void) {
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) done.current();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);
  return done;
}
