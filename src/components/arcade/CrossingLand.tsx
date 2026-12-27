/** INFINITO's land seen up close, as on the map (LevelCrossing,
 *  LevelFailed): what is far, the ground, its marks and the way. `walk`: the
 *  stretch to the last level is walked now */
import type { ReactNode } from "react";

import type { levelWay } from "../../modes/arcade/landscape";

export default function CrossingLand({ way, walk = false }: { way: ReturnType<typeof levelWay>; walk?: boolean }) {
  const land = (kind: "far" | "land", children: ReactNode) => (
    <svg className={`level-cross__way level-cross__way--${kind}`} viewBox={way.viewBox} aria-hidden="true">
      {children}
    </svg>
  );
  return (
    <>
      {land(
        "far",
        <>
          <defs>
            {way.stops.map((stops, i) => (
              <linearGradient key={i} id={`era-way-${i}`} gradientUnits="userSpaceOnUse" x1="0" x2={way.end} y1="0" y2="0">
                {stops.map(([x, c]) => (
                  <stop key={x} offset={(x / way.end).toFixed(5)} stopColor={c} />
                ))}
              </linearGradient>
            ))}
          </defs>
          <path d={way.far} fill="url(#era-way-0)" />
        </>,
      )}
      {land(
        "land",
        <>
          <path className="level-cross__ridge" d={way.ridge} fill="url(#era-way-0)" />
          {way.marks.map(({ kind, d }) => (
            <path key={kind + d} className={`arcade-map__${kind}`} d={d} />
          ))}
          <path d={way.near} fill="url(#era-way-1)" />
          <polyline className="arcade-map__way" points={way.dots} />
          <polyline className="level-cross__walked" points={way.walked} />
          {walk && <polyline className="level-cross__walked is-new" pathLength={1} points={way.walk} />}
        </>,
      )}
    </>
  );
}
