/**
 * A game of INFINITO begins (asked for by the user: BABEL's tower goes up and
 * this had nothing), over its welcome and on the ground of the walk between
 * levels (LevelCrossing): from afar, the era's levels land on their tops, the
 * last one first; the light comes up while the view goes down to level 1,
 * which lights up, and the era's sign. Once per game; a tap or a key skips it.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import { biomeOf, eraColor, levelWay } from "../../modes/arcade/landscape";
import { sceneOf } from "../../scenes/scenes";
import useArcadeStore from "../../store/useArcadeStore";
import { sfxAt } from "../../utils/sfx";
import { LevelTile } from "./ArcadeMap";
import CrossingLand from "./CrossingLand";
import { begun } from "./crossed";

/** Levels 1, 2 and 3: each one falls as the view goes by, on a phone too
 *  (they go with `.level-cross--start` in levelCrossing.scss) */
const LAND_MS = [2050, 950, 450];
const HIT_MS = 290;
const SIGN_MS = 2700;
/** It fades: the welcome under it, waiting till now, comes in */
const OUT_MS = 3900;
const END_MS = 4400;
const ERA = 1;

const hold = (on: boolean) => void document.documentElement.classList.toggle("is-journey", on);

function Journey({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();
  const [there, setThere] = useState(false);
  const [{ w, h }] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  // (our own drawing: nothing in it comes from outside)
  const sky = useMemo(() => sceneOf(`era-${ERA}`).draw(w, h, "journey"), [w, h]);
  // (level 1 to 2: the view ends on the first of the two)
  const way = useMemo(() => levelWay(ERA * 3 - 1, 2), []);
  const levels = way.tiles.map((x) => x.level);
  const done = useRef(onDone);
  done.current = onDone;

  useLayoutEffect(() => {
    hold(true);
    return () => hold(false);
  }, []);
  useEffect(() => {
    const cancelSounds = sfxAt(
      ...LAND_MS.map((ms, i): [number, "storey", { volume: number; rate: number }] => [
        ms + HIT_MS,
        "storey",
        { volume: 0.35, rate: 1.2 - i * 0.15 },
      ]),
      // (its last chord, with the sign)
      [SIGN_MS - 2600, "eraCross", { volume: 0.8 }],
    );
    const ids = [
      setTimeout(() => setThere(true), SIGN_MS - 200),
      setTimeout(() => hold(false), OUT_MS),
      setTimeout(() => done.current(), END_MS),
    ];
    // (Enter would press the welcome's button, still unseen)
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
  }, []);

  return createPortal(
    <div
      className="level-cross level-cross--start"
      role="presentation"
      onClick={() => done.current()}
      style={
        {
          "--era": eraColor(ERA),
          "--ratio": way.ratio,
          "--from": `${-way.from}%`,
          "--to": `${-way.from}%`,
          // (from level 1 to the era's last one, in the drawing's units)
          "--dist": (way.tiles[2].x - way.tiles[0].x) * 10,
        } as CSSProperties
      }
    >
      <svg
        className="level-cross__sky"
        viewBox={`0 0 ${w} ${h}`}
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        dangerouslySetInnerHTML={{ __html: sky }}
      />
      <span className="level-cross__light" />
      <div className="level-cross__camera">
        <CrossingLand way={way} />
        <div className="level-cross__way level-cross__way--tiles" aria-hidden="true">
          {way.tiles.map(({ level, x, y }) => {
            const here = there && level === levels[0];
            return <LevelTile key={level} level={level} x={x} y={y} state={here ? "now" : "off"} here={here} star={false} />;
          })}
        </div>
      </div>
      <span className="level-cross__night" />
      <div className="level-cross__sign" role="status">
        <b>{t("arcade.era", { era: ERA })}</b>
        <span>{t(`arcade.lands.${biomeOf(ERA).index}`)}</span>
      </div>
    </div>,
    document.body,
  );
}

export default function JourneyStart() {
  const run = useArcadeStore((s) => s.run);
  const [on, setOn] = useState(() => !begun.has(run));
  useEffect(() => {
    begun.add(run);
  }, [run]);
  return on ? <Journey onDone={() => setOn(false)} /> : null;
}
