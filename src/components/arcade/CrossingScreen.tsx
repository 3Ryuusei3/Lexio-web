/** The full screen INFINITO's moments share (JourneyStart, LevelCrossing,
 *  LevelFailed): the era's sky, what happens on its ground and the sign. A tap
 *  anywhere skips it (the keys: useSkip) */
import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { eraColor, type levelWay } from "../../modes/arcade/landscape";
import { sceneOf } from "../../scenes/scenes";

export default function CrossingScreen({
  className,
  era,
  skies,
  way,
  to = way.from,
  vars,
  before,
  sign,
  onSkip,
  children,
}: {
  className: string;
  era: number;
  /** The eras whose skies it goes through, each with its drawing's seed */
  skies: { era: number; seed: string }[];
  way: ReturnType<typeof levelWay>;
  /** Where the view ends (it stays where it starts unless given) */
  to?: number;
  /** Its own CSS variables */
  vars?: Record<`--${string}`, string | number>;
  /** A sign before that one, that goes as the view leaves */
  before?: ReactNode;
  sign: ReactNode;
  onSkip: () => void;
  children: ReactNode;
}) {
  const [{ w, h }] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  // (our own drawings: nothing in them comes from outside)
  const key = skies.map((s) => `${s.era}/${s.seed}`).join();
  const drawn = useMemo(
    () => skies.map((s) => sceneOf(`era-${s.era}`).draw(w, h, s.seed)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, w, h],
  );
  return createPortal(
    <div
      className={`level-cross level-cross--${className}`}
      role="presentation"
      onClick={onSkip}
      style={
        {
          "--era": eraColor(era),
          "--ratio": way.ratio,
          "--from": `${-way.from}%`,
          "--to": `${-to}%`,
          "--half": `${-(way.from + to) / 2}%`,
          ...vars,
        } as CSSProperties
      }
    >
      {drawn.map((__html, i) => (
        <svg
          key={i}
          className={`level-cross__sky ${i ? "is-new" : ""}`}
          viewBox={`0 0 ${w} ${h}`}
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
          dangerouslySetInnerHTML={{ __html }}
        />
      ))}
      {children}
      {before && (
        <div className="level-cross__sign level-cross__sign--before" role="status">
          {before}
        </div>
      )}
      <div className="level-cross__sign" role="status">
        {sign}
      </div>
    </div>,
    document.body,
  );
}
