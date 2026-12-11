import { useEffect } from "react";

/**
 * The points screens reveal their lines one by one: on phones the box's
 * scroll follows them down, to the run's total in blue at the end, so the
 * last line shown is always in sight. `step` is how many are shown.
 * (Scrolled by hand: scrollIntoView did nothing in iOS's nested scroller)
 */
export default function useFollowReveal(step: number, selector = ".babel-score__line, .babel-score__run") {
  useEffect(() => {
    if (step <= 0) return;
    const id = requestAnimationFrame(() => {
      const shown = Array.from(document.querySelectorAll<HTMLElement>(selector)).filter(
        (el) => !el.classList.contains("is-pending") && el.offsetParent !== null,
      );
      const last = shown[shown.length - 1];
      const scroller = last?.closest<HTMLElement>(".babel-scroll");
      if (!last || !scroller) return;
      const below = last.getBoundingClientRect().bottom - scroller.getBoundingClientRect().bottom + 16;
      if (below > 0) scroller.scrollTo({ top: scroller.scrollTop + below, behavior: "smooth" });
    });
    return () => cancelAnimationFrame(id);
  }, [step, selector]);
}
