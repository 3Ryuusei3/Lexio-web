import { useLayoutEffect, useRef, type ReactNode } from "react";

/**
 * A line of text that never gets cut with "…": when it doesn't fit its box
 * (a long player name, a button with a name in it) its letters get smaller
 * until it does, down to `min` of their size.
 */
export default function FitText({
  children,
  className = "",
  min = 0.5,
}: {
  children: ReactNode;
  className?: string;
  min?: number;
}) {
  const boxRef = useRef<HTMLSpanElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const box = boxRef.current;
    const text = textRef.current;
    if (!box || !text) return;
    const fit = () => {
      // Measured at full size every time (the box may have grown)
      box.style.removeProperty("--fit");
      // (rects: an inline text has no scrollWidth; both scaled alike by any
      // transform on the way, so their ratio holds)
      const room = box.getBoundingClientRect().width;
      const need = text.getBoundingClientRect().width;
      if (room > 0 && need > room + 0.5) {
        box.style.setProperty("--fit", String(Math.max(min, (room - 1) / need)));
      }
    };
    fit();
    // (the box changes with the screen; the text, with the font loading)
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    void document.fonts?.ready.then(fit);
    return () => ro.disconnect();
  }, [children, min]);

  return (
    <span ref={boxRef} className={`fit-text ${className}`}>
      <span ref={textRef} className="fit-text__inner">
        {children}
      </span>
    </span>
  );
}
