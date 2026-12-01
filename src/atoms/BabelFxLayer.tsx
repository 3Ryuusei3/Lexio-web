import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import useBabelStore, { type BabelFx } from "../store/useBabelStore";
import { Coin } from "./BabelFloorBar";

/** Where each kind of thing flies to (elements with data-fx-target) */
const TARGET: Record<BabelFx["kind"], string> = {
  coins: "coins",
  seconds: "clock",
  points: "points",
};

interface Flight {
  id: number;
  fx: BabelFx;
  x: number;
  y: number;
  dx: number;
  dy: number;
  target: Element;
}

const center = (el: Element) => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
};

/** The word that caused it, if it's on screen; else the input; else just
 *  under the target */
const sourceOf = (fx: BabelFx, target: Element) => {
  const word = fx.word && document.querySelector(`.wordlist [data-word="${CSS.escape(fx.word)}"]`);
  const el = word || document.querySelector("[data-fx-source]");
  if (el) {
    const c = center(el);
    if (c.w > 0 && c.h > 0) return c;
  }
  const t = center(target);
  return { ...t, y: t.y + 64 };
};

/**
 * BABEL floor: what the cards give flies to where it counts (a coin to the
 * purse, "+2 s" to the clock, "+5" to the score) and the target bumps when
 * it lands. The host adds the things to the run (run.fx), so every screen of
 * a room plays the same ones; this only plays the ones it hasn't seen.
 */
export default function BabelFxLayer() {
  const { t } = useTranslation();
  const fx = useBabelStore((s) => s.fx);
  const seenRef = useRef<Set<number> | null>(null);
  const [flights, setFlights] = useState<Flight[]>([]);

  useEffect(() => {
    // What was there before this screen opened is not played
    if (!seenRef.current) {
      seenRef.current = new Set(fx.map((f) => f.id));
      return;
    }
    const seen = seenRef.current;
    const fresh = fx.filter((f) => !seen.has(f.id));
    if (fresh.length === 0) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const next: Flight[] = [];
    for (const f of fresh) {
      seen.add(f.id);
      const target = document.querySelector(`[data-fx-target="${TARGET[f.kind]}"]`);
      if (!target) continue;
      if (reduced) {
        bump(target);
        continue;
      }
      const from = sourceOf(f, target);
      const to = center(target);
      next.push({
        id: f.id,
        fx: f,
        x: from.x,
        y: from.y,
        dx: to.x - from.x,
        dy: to.y - from.y,
        target,
      });
    }
    if (next.length) setFlights((prev) => [...prev, ...next]);
  }, [fx]);

  const land = (id: number, target: Element) => {
    bump(target);
    setFlights((prev) => prev.filter((f) => f.id !== id));
  };

  if (flights.length === 0) return null;
  return createPortal(
    <div className="babel-fx" aria-hidden="true">
      {flights.map((f, i) => (
        <span
          key={f.id}
          className={`babel-fx__chip babel-fx__chip--${f.fx.kind} ${f.fx.amount < 0 ? "is-minus" : ""}`}
          style={{ left: f.x, top: f.y }}
          ref={(el) => {
            if (!el || el.dataset.flying) return;
            el.dataset.flying = "1";
            const a = el.animate(
              [
                { transform: "translate(-50%, -50%) scale(0.5)", opacity: 0 },
                {
                  transform: "translate(-50%, calc(-50% - 1.25rem)) scale(1.15)",
                  opacity: 1,
                  offset: 0.3,
                },
                {
                  transform: `translate(calc(-50% + ${f.dx}px), calc(-50% + ${f.dy}px)) scale(0.7)`,
                  opacity: 0.9,
                },
              ],
              {
                duration: 950,
                delay: (i % 4) * 90,
                easing: "cubic-bezier(0.45, 0, 0.7, 1)",
                fill: "both",
              },
            );
            a.onfinish = () => land(f.id, f.target);
          }}
        >
          {f.fx.kind === "coins" ? (
            <>
              <Coin />+{f.fx.amount}
            </>
          ) : f.fx.kind === "seconds" ? (
            `${f.fx.amount > 0 ? "+" : "−"}${Math.abs(f.fx.amount)} ${t("common.seconds")}`
          ) : (
            `+${f.fx.amount}`
          )}
        </span>
      ))}
    </div>,
    document.body,
  );
}

/** The target bumps when something lands on it */
function bump(target: Element) {
  target.animate?.(
    // (the scale property: their own transforms stay)
    [{ scale: "1" }, { scale: "1.14" }, { scale: "1" }],
    { duration: 320, easing: "ease-out" },
  );
}
