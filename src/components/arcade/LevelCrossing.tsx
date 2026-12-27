/**
 * To the next level (asked for by the user: going into an era went almost
 * unseen, and then every level the same way): a calm walk, close to the
 * ground of the map: the level just played fills up (its star too), the way
 * goes on to the next one, which lights up, and its sign. A level's is short; its era's threshold, a bit longer; into a new
 * era, whole: the sky changes and its light comes up. Nothing spins, flashes
 * nor shakes (a vortex that swallowed the screen was too fast and annoying).
 * Once per level, between its points and what comes; a tap or a key skips
 * it. The screen under it is already on the new level.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import { biomeOf, eraColor, isDarkEra, levelWay } from "../../modes/arcade/landscape";
import { eraOf, isThreshold } from "../../modes/arcade/eras";
import { sceneOf } from "../../scenes/scenes";
import useArcadeStore from "../../store/useArcadeStore";
import { sfxAt } from "../../utils/sfx";
import { LevelTile } from "./ArcadeMap";

/** The level played fills up, then the walk (levelCrossing.scss, `--lead`) */
const FILL_MS = 350;
const LEAD_MS = 1000;
/** The walk and its sign, times each kind's share, all at one pace (`--t`) */
const WALK_MS = 5400;
const SHARE = { era: 0.9, threshold: 0.62, level: 0.52 };
/** When the sign comes (and its sound's last chord), without the share */
const SIGN_MS = 2600;

export default function LevelCrossing({ level, onDone }: { level: number; onDone: () => void }) {
  const { t } = useTranslation();
  const era = eraOf(level);
  const kind = eraOf(level - 1) !== era ? "era" : isThreshold(level) ? "threshold" : "level";
  const perfect = useArcadeStore((s) => s.run.perfectLevels)?.includes(level - 1);
  const [stage, setStage] = useState<"played" | "full" | "there">("played");
  const [{ w, h }] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  // (our own drawings: nothing in them comes from outside)
  const skies = useMemo(
    () => (kind === "era" ? [era - 1, era] : [era]).map((e) => sceneOf(`era-${e}`).draw(w, h, `crossing-${e}`)),
    [kind, era, w, h],
  );
  const way = useMemo(() => levelWay(level), [level]);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const sign = LEAD_MS + SIGN_MS * SHARE[kind];
    const cancelSounds = sfxAt(
      [FILL_MS, isThreshold(level - 1) ? "vortex" : "levelFill", { volume: 0.5 }],
      // (their last chord, with the sign)
      kind === "era" ? [sign - 2600, "eraCross"] : [sign - 1460, "mapWalk", { volume: 0.6 }],
    );
    const ids = [
      setTimeout(() => setStage("full"), FILL_MS),
      setTimeout(() => setStage("there"), sign),
      setTimeout(() => done.current(), LEAD_MS + WALK_MS * SHARE[kind]),
    ];
    // (Enter would press the button that starts the level, still unseen)
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) done.current();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      cancelSounds();
      ids.forEach(clearTimeout);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [kind, level]);

  const name = t(`arcade.lands.${biomeOf(era).index}`);
  const land = (kind: "far" | "land", children: React.ReactNode) => (
    <svg className={`level-cross__way level-cross__way--${kind}`} viewBox={way.viewBox} aria-hidden="true">
      {children}
    </svg>
  );
  return createPortal(
    <div
      className={`level-cross level-cross--${kind}`}
      role="presentation"
      onClick={() => done.current()}
      style={
        {
          "--t": SHARE[kind],
          "--era": eraColor(era),
          "--ratio": way.ratio,
          "--from": `${-way.from}%`,
          "--to": `${-way.to}%`,
          "--half": `${-(way.from + way.to) / 2}%`,
        } as CSSProperties
      }
    >
      {skies.map((__html, i) => (
        <svg
          key={i}
          className={`level-cross__sky ${i ? "is-new" : ""}`}
          viewBox={`0 0 ${w} ${h}`}
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
          dangerouslySetInnerHTML={{ __html }}
        />
      ))}
      <span className="level-cross__light" />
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
          <polyline className="level-cross__walked is-new" pathLength={1} points={way.walk} />
        </>,
      )}
      <div className="level-cross__way level-cross__way--tiles" aria-hidden="true">
        {way.tiles.map(({ level: l, x, y }) => {
          const played = l === level - 1;
          const filled = l < level - 1 || (played && stage !== "played");
          const next = l === level && stage === "there";
          return (
            <LevelTile
              key={l}
              level={l}
              x={x}
              y={y}
              state={filled ? "done" : played || next ? "now" : "off"}
              here={(played && stage !== "there") || next}
              filling={played && filled}
              star={played && filled && !!perfect}
            />
          );
        })}
      </div>
      <div className="level-cross__sign" role="status">
        <b>{kind === "era" ? t("arcade.era", { era }) : t("arcade.crossLevel", { level })}</b>
        {kind === "era" && <span>{isDarkEra(era) ? t("arcade.landNight", { land: name }) : name}</span>}
        {kind === "threshold" && <span>{t("arcade.crossThreshold")}</span>}
      </div>
    </div>,
    document.body,
  );
}
