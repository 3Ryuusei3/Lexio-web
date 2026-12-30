import { useLayoutEffect, useRef, useState } from "react";

import useMobileLayout from "../../hooks/useMobileLayout";

/** The frame: ink, as the box's own edge; in HIPER, a theatre's curtain with
 *  its gold lines (chosen by the user: the last step was hardly noticed) */
const INK = "#24004a";
const CURTAIN = "#a3164a";
const GOLD = "#ffcc1f";
const OFF = "#4d3a6e";
const YELLOW = "#ffd84a";
const RED = "#ff5a52";
/** Each step's bulbs, one and the next: MODO, every other one lit; SÚPER, the
 *  rest too, in red; HIPER, the same, the frame turns curtain red and the box
 *  changes colour (index.scss).
 *  Two colours at most: with a blue it looked like Christmas (the user) */
const STEPS = [[OFF], [YELLOW, OFF], [YELLOW, RED], [YELLOW, RED]];
/** The bulbs go in groups of this many (so the turn closes well) */
const ROUND = 2;
/** They light up a stretch at a time: that many repaints, not one a frame */
const STRETCHES = 16;

interface Box {
  w: number;
  h: number;
  border: number;
  radius: number;
}

/** Where the bulbs go: evenly along a rounded box, from the top's middle */
export function bulbPoints(w: number, h: number, r: number, inset: number, gap: number) {
  const iw = w - 2 * inset;
  const ih = h - 2 * inset;
  const rad = Math.max(0, Math.min(r - inset, iw / 2, ih / 2));
  const [sx, sy, arc] = [iw - 2 * rad, ih - 2 * rad, (Math.PI * rad) / 2];
  const total = 2 * sx + 2 * sy + 4 * arc;
  const n = Math.max(ROUND, Math.round(total / gap / ROUND) * ROUND);
  // Each piece of the way: its length, and the point at a share of it
  const corner = (cx: number, cy: number, from: number) => (k: number) => {
    const a = from + (k * Math.PI) / 2;
    return [cx + rad * Math.cos(a), cy + rad * Math.sin(a)];
  };
  const pieces: [number, (k: number) => number[]][] = [
    [sx / 2, (k) => [iw / 2 + (k * sx) / 2, 0]],
    [arc, corner(iw - rad, rad, -Math.PI / 2)],
    [sy, (k) => [iw, rad + k * sy]],
    [arc, corner(iw - rad, ih - rad, 0)],
    [sx, (k) => [iw - rad - k * sx, ih]],
    [arc, corner(rad, ih - rad, Math.PI / 2)],
    [sy, (k) => [0, ih - rad - k * sy]],
    [arc, corner(rad, rad, Math.PI)],
    [sx / 2, (k) => [rad + (k * sx) / 2, 0]],
  ];
  return Array.from({ length: n }, (_, i) => {
    let at = (i / n) * total;
    let piece = 0;
    while (piece < pieces.length - 1 && at > pieces[piece][0]) at -= pieces[piece++][0];
    const [length, point] = pieces[piece];
    const [x, y] = point(length ? Math.min(1, at / length) : 0);
    return [x + inset, y + inset] as const;
  });
}

/**
 * MODO LEXIO: a frame of light bulbs on the edge of the box it is in, as a
 * theatre's sign. A step up, they light up once around; then, still. Drawn
 * over the box's border and the page's margin: the board gives up no room.
 */
export default function LexioBulbs({ tier, small }: { tier: number; small?: boolean }) {
  const phone = useMobileLayout() || small;
  const ref = useRef<SVGSVGElement>(null);
  const [box, setBox] = useState<Box | null>(null);
  // The step before: its colours stay on under the new ones as they come
  // (state, not a ref: it must last through every other render of this step)
  const [step, setStep] = useState({ tier, from: 0 });
  if (step.tier !== tier) setStep({ tier, from: step.tier });
  // (HIPER: all off and round again, as the box changes)
  const from = tier === 3 ? 0 : step.from;
  useLayoutEffect(() => {
    const host = ref.current?.parentElement;
    if (!host) return;
    const measure = () => {
      const cs = getComputedStyle(host);
      const next = {
        w: host.offsetWidth,
        h: host.offsetHeight,
        border: parseFloat(cs.borderTopWidth) || 0,
        radius: parseFloat(cs.borderTopLeftRadius) || 0,
      };
      setBox((b) => (b && b.w === next.w && b.h === next.h && b.radius === next.radius ? b : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(host);
    return () => ro.disconnect();
  }, []);

  // (in the box's own scale: 1 where its text is 16 px)
  const rem = typeof window === "undefined" ? 1 : parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;
  const k = small ? 1 : rem;
  const band = (phone ? 8 : 20) * k;
  const edge = (phone ? 1.5 : 3) * k;
  const inset = box ? (phone ? box.border / 2 - k : box.border / 2) : 0;
  const points = box ? bulbPoints(box.w, box.h, box.radius, inset, (phone ? 11 : 22) * k) : [];
  const per = Math.ceil(points.length / STRETCHES);
  const bulbs = (at: number, sweep: boolean) =>
    Array.from({ length: Math.ceil(points.length / per) || 0 }, (_, s) => (
      <g key={s} className={sweep ? "is-coming" : undefined} style={{ "--s": s } as React.CSSProperties}>
        {points.slice(s * per, (s + 1) * per).map(([x, y], i) => (
          <circle
            key={i}
            cx={x.toFixed(1)}
            cy={y.toFixed(1)}
            r={((phone ? 2.6 : 5.8) * k).toFixed(2)}
            fill={STEPS[at][(s * per + i) % STEPS[at].length]}
          />
        ))}
      </g>
    ));
  const up = step.tier > step.from;
  const frame = box && {
    x: inset,
    y: inset,
    width: box.w - 2 * inset,
    height: box.h - 2 * inset,
    rx: Math.max(0, box.radius - inset),
    fill: "none",
  };
  return (
    <svg
      ref={ref}
      // (a step up mid-mode: its sign darkens the screen first, and they wait)
      className={`lexio-bulbs${step.from && up ? " is-after-sign" : ""}`}
      aria-hidden="true"
      width={box?.w ?? 0}
      height={box?.h ?? 0}
      style={{ left: -(box?.border ?? 0), top: -(box?.border ?? 0) }}
    >
      {frame && (
        <>
          <rect {...frame} stroke={INK} strokeWidth={band + 2 * edge} />
          {tier === 3 && (
            <g className="lexio-bulbs__curtain">
              <rect {...frame} stroke={GOLD} strokeWidth={band + 2 * edge} />
              <rect {...frame} stroke={CURTAIN} strokeWidth={band} />
            </g>
          )}
          {up && <g>{bulbs(from, false)}</g>}
          <g key={tier}>{bulbs(tier, up)}</g>
        </>
      )}
    </svg>
  );
}
