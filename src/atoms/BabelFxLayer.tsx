import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import useBabelStore, { type BabelFx } from "../store/useBabelStore";
import { Coin } from "./BabelFloorBar";
import BabelGlyph, { hasGlyph } from "./BabelGlyph";

/** Where each kind of thing flies to (elements with data-fx-target) */
const TARGET: Record<BabelFx["kind"], string> = {
  coins: "coins",
  seconds: "clock",
  points: "points",
};

/** Cards whose chip leaves from the board's letters, not from a word */
const FROM_BOARD = ["whirlPact", "storm"];
/** Cards whose word gives a ring when found (Diana, Cazador, Palabra de oro) */
const RING_CARDS = ["target", "hunter", "golden"];
/** The floor's start: its chips wait for the board to drop in */
const START_DELAY_MS = 1300;
const START_FRESH_MS = 10000;
/** Prórroga: its chip leaves as its sign does */
const CALM_DELAY_MS = 650;
/** A chip that drops keeps this far from the screen's sides (half a chip) */
const EDGE_PX = 56;

interface Point {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Flight {
  id: number;
  fx: BabelFx;
  x: number;
  y: number;
  dx: number;
  dy: number;
  /** Lost (seconds, coins, points): it drops from where it counts */
  drop: boolean;
  delay: number;
  target: Element;
}

interface Ring {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  round: boolean;
}

const center = (el: Element): Point => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
};

const wordEl = (word?: string) =>
  word ? document.querySelector(`.wordlist [data-word="${CSS.escape(word)}"]`) : null;

/** The word that caused it, if it's on screen; the board for what comes
 *  from the letters; else the input; else just under the target */
const sourceOf = (fx: BabelFx, target: Element): Point => {
  if (fx.card === "calm") {
    return { x: window.innerWidth / 2, y: center(target).y + 96, w: 1, h: 1 };
  }
  const board =
    fx.start || (fx.card && FROM_BOARD.includes(fx.card))
      ? document.querySelector(".selectedWord")
      : null;
  const el = board || wordEl(fx.word) || document.querySelector("[data-fx-source]");
  if (el) {
    const c = center(el);
    if (c.w > 0 && c.h > 0) return c;
  }
  const t = center(target);
  return { ...t, y: t.y + 64 };
};

/**
 * BABEL floor: what the cards give flies to where it counts (a coin to the
 * purse, "+2 s" to the clock, "+5" to the score) with the card's sign on it,
 * and the target bumps when it lands. What they take drops from there (the
 * clock shakes). The host adds the things to the run (run.fx), so every
 * screen of a room plays the same ones; this only plays the ones it hasn't
 * seen.
 */
export default function BabelFxLayer() {
  const { t } = useTranslation();
  const fx = useBabelStore((s) => s.fx);
  const seenRef = useRef<Set<number> | null>(null);
  const [flights, setFlights] = useState<Flight[]>([]);
  const [rings, setRings] = useState<Ring[]>([]);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
    },
    [],
  );

  useEffect(() => {
    const launch = (list: BabelFx[]) => {
      const next: Flight[] = [];
      const ring: Ring[] = [];
      // (chips leaving the same place: one above the other)
      const stack = new Map<string, number>();
      for (const f of list) {
        const target = document.querySelector(`[data-fx-target="${TARGET[f.kind]}"]`);
        if (!target) continue;
        const to = center(target);
        // Lost points stay on their word (Mano fría); seconds and coins
        // lost drop from the clock, the purse
        const drop = f.amount < 0;
        const from = drop ? (f.kind === "points" && wordEl(f.word) ? sourceOf(f, target) : to) : sourceOf(f, target);
        const key = `${Math.round(from.x)}:${Math.round(from.y)}`;
        const nth = stack.get(key) ?? 0;
        stack.set(key, nth + 1);
        const y = from.y - nth * 30;
        // (what drops stays where it is: kept inside the screen, the purse
        // is at its very edge on phones)
        const x = drop ? Math.min(Math.max(from.x, EDGE_PX), window.innerWidth - EDGE_PX) : from.x;
        next.push({
          id: f.id,
          fx: f,
          x,
          y,
          dx: to.x - x,
          dy: to.y - y,
          drop,
          // (the floor's start: one after another, each one read)
          delay: f.card === "calm" ? CALM_DELAY_MS : next.length * (f.start ? 380 : 90),
          target,
        });
        if (drop && f.kind !== "points") shake(target);
        const el = !drop && f.card && RING_CARDS.includes(f.card) ? wordEl(f.word) : null;
        if (el && !ring.some((r) => r.id === f.id)) {
          const c = center(el);
          ring.push({ id: f.id, x: c.x, y: c.y, w: c.w, h: c.h, round: false });
        }
      }
      if (next.length) setFlights((prev) => [...prev, ...next]);
      if (ring.length) setRings((prev) => [...prev, ...ring]);
    };

    // What was there before this screen opened is not played, but what the
    // floor's start gave (Interés, Hipoteca, Vértigo): once the board is in
    if (!seenRef.current) {
      seenRef.current = new Set(fx.map((f) => f.id));
      const start = fx.filter((f) => f.start && Date.now() - f.id / 100 < START_FRESH_MS);
      if (start.length) timers.current.push(setTimeout(() => launch(start), START_DELAY_MS));
      return;
    }
    const seen = seenRef.current;
    const fresh = fx.filter((f) => !seen.has(f.id));
    if (fresh.length === 0) return;
    fresh.forEach((f) => seen.add(f.id));
    launch(fresh);
  }, [fx]);

  const land = (f: Flight) => {
    if (!f.drop) {
      bump(f.target, f.fx.card === "calm");
      // Prórroga: a wave leaves the clock as it fills again
      if (f.fx.card === "calm") {
        const c = center(f.target);
        setRings((prev) => [...prev, { id: f.id, x: c.x, y: c.y, w: c.w, h: c.h, round: true }]);
      }
    }
    setFlights((prev) => prev.filter((x) => x.id !== f.id));
  };

  if (flights.length === 0 && rings.length === 0) return null;
  return createPortal(
    <div className="babel-fx" aria-hidden="true">
      {rings.map((r) => (
        <span
          key={`ring-${r.id}`}
          className={`babel-fx__ring ${r.round ? "babel-fx__ring--round" : ""}`}
          style={{ left: r.x, top: r.y, width: r.w, height: r.h }}
          onAnimationEnd={() => setRings((prev) => prev.filter((x) => x !== r))}
        />
      ))}
      {flights.map((f) => (
        <span
          key={f.id}
          className={`babel-fx__chip babel-fx__chip--${f.fx.kind} ${f.drop ? "is-minus" : ""}`}
          style={{ left: f.x, top: f.y }}
          ref={(el) => {
            if (!el || el.dataset.flying) return;
            el.dataset.flying = "1";
            const a = el.animate(
              f.drop
                ? [
                    { transform: "translate(-50%, -50%) scale(0.5)", opacity: 0 },
                    {
                      transform: "translate(-50%, calc(-50% + 1.5rem)) scale(1.15)",
                      opacity: 1,
                      offset: 0.2,
                    },
                    {
                      transform: "translate(-50%, calc(-50% + 1.75rem)) scale(1)",
                      opacity: 1,
                      offset: 0.65,
                    },
                    {
                      transform: "translate(-50%, calc(-50% + 3.5rem)) scale(0.85) rotate(8deg)",
                      opacity: 0,
                    },
                  ]
                : [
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
                duration: f.drop ? 1100 : 950,
                delay: f.delay,
                easing: f.drop ? "ease-out" : "cubic-bezier(0.45, 0, 0.7, 1)",
                fill: "both",
              },
            );
            a.onfinish = () => land(f);
          }}
        >
          {f.fx.card && hasGlyph(f.fx.card) && f.fx.card !== "coins" && (
            <BabelGlyph id={f.fx.card} className="babel-fx__glyph" />
          )}
          {f.fx.kind === "coins" ? (
            <>
              <Coin />
              {sign(f.fx.amount)}
              {Math.abs(f.fx.amount)}
            </>
          ) : f.fx.kind === "seconds" ? (
            `${sign(f.fx.amount)}${Math.abs(f.fx.amount)} ${t("common.seconds")}`
          ) : (
            `${sign(f.fx.amount)}${Math.abs(f.fx.amount)}`
          )}
        </span>
      ))}
    </div>,
    document.body,
  );
}

const sign = (n: number) => (n < 0 ? "−" : "+");

/** The target bumps when something lands on it (more for Prórroga) */
function bump(target: Element, big = false) {
  target.animate?.(
    // (the scale property: their own transforms stay)
    [{ scale: "1" }, { scale: big ? "1.3" : "1.14" }, { scale: "1" }],
    { duration: big ? 480 : 320, easing: "ease-out" },
  );
}

/** The target shakes when it loses something */
function shake(target: Element) {
  target.animate?.(
    [
      { translate: "0 0" },
      { translate: "-0.25rem 0" },
      { translate: "0.25rem 0" },
      { translate: "-0.1875rem 0" },
      { translate: "0.125rem 0" },
      { translate: "0 0" },
    ],
    { duration: 360, easing: "ease-out" },
  );
}
