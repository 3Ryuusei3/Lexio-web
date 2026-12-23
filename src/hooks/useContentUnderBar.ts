import { useEffect } from "react";

/** Less than this left to scroll (px): only the page's end margin */
const SPARE = 8;

/**
 * Phones: `html.under-bar` while there's page left below, under the button
 * bar (`.screen-actions`). Only then does the bar have a background, a fade
 * in the page's colour; the rest of the time the page's dots show behind it.
 */
export default function useContentUnderBar(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const html = document.documentElement;
    let raf = 0;
    const measure = () => {
      raf = 0;
      html.classList.toggle("under-bar", html.scrollHeight - window.innerHeight - window.scrollY > SPARE);
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    // (the page's height changes with every screen, tab or opened row)
    const ro = new ResizeObserver(schedule);
    ro.observe(document.body);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    schedule();
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      html.classList.remove("under-bar");
    };
  }, [on]);
}
