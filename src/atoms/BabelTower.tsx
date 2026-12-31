import { lazy, Suspense, useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";

import useBabelStore from "../store/useBabelStore";
import useMobileLayout from "../hooks/useMobileLayout";
import BabelSky from "./BabelSky";
import { HeartIcon } from "./BabelFloorBar";
import BossIcon from "./BossIcon";
import PerfectStar from "./PerfectStar";
import releaseFocus from "../utils/releaseFocus";

import { minionOf } from "../modes/babel/bosses";
import { computeEffects } from "../modes/babel/cards";
import { skyGround } from "../scenes/babelSkies";
import {
  BOSS_FLOOR,
  ELITE_FLOORS,
  FLOORS,
  eliteTier,
  shopAfter,
  stopAfter,
} from "../modes/babel/floors";

const BabelFloorWindow = lazy(() => import("../components/babel/BabelFloorWindow"));

interface Props {
  /** Floor being played or just passed */
  floor: number;
  /** Every floor up to `floor` is done (between floors, end of a won run) */
  passed?: boolean;
  /** The run ended on `floor` */
  lost?: boolean;
  /** At the stop after this floor (shop / event screen) */
  atStop?: number;
  /** Between floors, where you go next isn't lit yet (the climb, before it
   *  gets there) */
  quiet?: boolean;
  /** A run about to start, still going up: floor 1 isn't marked yet */
  rising?: boolean;
  /** The run was won: the crown on its top (leave room over it) */
  crowned?: boolean;
  /** An extra life: a heart in the floor, instead of its number */
  heart?: boolean;
  className?: string;
  /** A floor already played, tapped: its summary */
  onFloor?: (floor: number) => void;
}

/** The tower, standing: floor 1 at the bottom, the boss at the top, each
 *  floor a bit narrower. A crossroads is two doors on the same floor (the
 *  elite one, the normal one); shops and the event are storeys of their own,
 *  with an awning and their name. It fills the height it is given. */
export default function BabelTower({
  floor,
  passed = false,
  lost = false,
  atStop,
  quiet = false,
  rising = false,
  crowned = false,
  heart = false,
  className = "",
  onFloor,
}: Props) {
  const { t } = useTranslation();
  // Stops you went through stay on the tower (even with Purista later)
  const visitedStops = useBabelStore((s) => s.visitedStops);
  // Purista: the shops still to come are closed
  const effects = computeEffects(useBabelStore((s) => s.cards));
  // Crossroads: the floors played elite, and the path chosen for the next
  const results = useBabelStore((s) => s.results);
  const eliteNow = useBabelStore((s) => s.elite);
  const eliteNext = useBabelStore((s) => s.eliteNext);
  // The run's boss, at the top, and the minions on its elites (other
  // bosses' ones)
  const bossId = useBabelStore((s) => s.bossId);
  const minions = useBabelStore((s) => s.minions);

  const visited = (f: number) =>
    atStop !== f && (visitedStops.includes(f) || (floor > f && !visitedStops.length));
  const closed = (f: number) =>
    stopAfter(f) === "shop" && !shopAfter(f, effects) && !visited(f) && atStop !== f;
  // Between floors, where you are or go to next: the stop over the floor
  // just passed (not been to yet) or the next floor
  const between = passed && !lost;
  const stopNext = between && stopAfter(floor) !== null && !visited(floor) && !closed(floor);
  const you = <i className={`babel-spire__you ${lost ? "is-lost" : ""}`} aria-hidden="true" />;

  const stopRow = (f: number) => {
    const stop = stopAfter(f);
    if (!stop) return null;
    const here = stopNext && !quiet && f === floor;
    const state = here ? "is-here" : visited(f) ? "is-done" : closed(f) ? "is-closed" : "";
    return (
      <span
        key={`stop${f}`}
        className="babel-spire__floor is-stop"
        // (as wide as halfway between its two floors)
        style={{ "--f": f + 0.5 } as CSSProperties}
        title={
          visited(f)
            ? t("babel.stops.visited")
            : closed(f)
              ? t("babel.stops.closed")
              : undefined
        }
      >
        {here && you}
        <span className={`babel-spire__room babel-spire__stop is-${stop} ${state}`}>
          <span>
            {visited(f) ? (
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 12.5 10 18.5 20 6.5" />
              </svg>
            ) : (
              <b>{stop === "shop" ? "$" : "?"}</b>
            )}
            {t(`babel.stops.${stop}`)}
          </span>
        </span>
      </span>
    );
  };

  const row = (f: number) => {
    const done = f < floor || (passed && f === floor);
    const now = f === floor && !passed && !rising;
    // Between floors: the one you go up to next
    const next = between && !stopNext && !quiet && f === floor + 1;
    const fork = ELITE_FLOORS.includes(f);
    const minion = minionOf(bossId, minions, eliteTier(f));
    // (the event's extra floor has the number of the one before it)
    const perfect =
      done && results.some((r) => r.floor === f && r.perfect && r.passed !== false && !r.bonus);
    const state = done ? "is-done" : now ? (lost ? "is-lost" : "is-now") : next ? "is-next" : "";
    // Crossroads. Played: the door taken lit, the other off; next: the one
    // chosen (both while none is)
    const elitePath = !fork
      ? null
      : done
        ? results.some((r) => r.floor === f && r.elite)
        : now
          ? // (just passed: its result already says which one it was)
            eliteNow || results.some((r) => r.floor === f && r.elite)
          : next
            ? eliteNext
            : null;
    const door = (isElite: boolean) => (
      <span
        className={`babel-spire__room ${isElite ? "is-elite" : ""} ${
          elitePath !== null && elitePath !== isElite ? "is-off" : state
        }`}
      >
        {heart && f === floor && elitePath === isElite ? (
          <HeartIcon />
        ) : isElite ? (
          minion ? (
            <BossIcon bossId={minion} level={eliteTier(f)} className="babel-spire__face" />
          ) : (
            <EliteIcon />
          )
        ) : (
          <span>{f}</span>
        )}
      </span>
    );
    return (
      <span
        key={f}
        className={`babel-spire__floor ${f === BOSS_FLOOR ? "is-top" : ""} ${f === floor ? "is-current" : ""}`}
        style={{ "--f": f } as CSSProperties}
        title={perfect ? t("babel.score.perfect") : undefined}
      >
        {crowned && f === BOSS_FLOOR && <TowerCrown />}
        {perfect && (
          <PerfectStar className={`babel-spire__star ${elitePath ? "is-left" : ""}`} />
        )}
        {(next || now) && you}
        {onFloor && results.some((r) => r.floor === f) && (
          <button
            type="button"
            className="babel-spire__open"
            onClick={(e) => (releaseFocus(e), onFloor(f))}
            aria-label={t("babel.floorSummary.open", { floor: f })}
            title={t("babel.floorSummary.open", { floor: f })}
          />
        )}
        {fork ? (
          <>
            {door(true)}
            {door(false)}
          </>
        ) : (
          <span className={`babel-spire__room ${f === BOSS_FLOOR ? "is-boss" : ""} ${state}`}>
            {/* (beaten, the boss is gone: a floor as the others) */}
            {heart && f === floor ? (
              <HeartIcon />
            ) : f !== BOSS_FLOOR || done ? (
              <span>{f}</span>
            ) : bossId ? (
              <BossIcon bossId={bossId} level={2} className="babel-spire__face" />
            ) : (
              <CrownIcon />
            )}
          </span>
        )}
      </span>
    );
  };

  return (
    <div
      className={`babel-spire ${className}`}
      role={onFloor ? "group" : "img"}
      aria-label={t("babel.floorOf", { floor })}
    >
      {Array.from({ length: FLOORS }, (_, i) => FLOORS - i).flatMap((f) => [stopRow(f), row(f)])}
    </div>
  );
}

/** Computers: the tower on the left of every screen between floors, as tall
 *  as the box. Phones have no room beside the content: they see it in the
 *  antesala (BabelNextFloor) */
export function BabelSideTower(props: Props) {
  const isMobile = useMobileLayout();
  const bossId = useBabelStore((s) => s.bossId);
  if (isMobile) return null;
  return (
    <div className={`babel-side-tower ${props.crowned ? "is-crowned" : ""}`} style={skyGround(bossId)}>
      <BabelSky />
      <i className="babel-side-tower__clouds" />
      <BabelTowerFloors {...props} />
    </div>
  );
}

/** The tower to look at between floors: a floor played opens its summary */
export function BabelTowerFloors(props: Props) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      <BabelTower {...props} onFloor={setOpen} />
      <Suspense fallback={null}>
        {open !== null && <BabelFloorWindow floor={open} onClose={() => setOpen(null)} />}
      </Suspense>
    </>
  );
}

/** The crown on the top of a tower conquered */
function TowerCrown() {
  return (
    <svg className="babel-spire__crown" viewBox="0 0 76 60" aria-hidden="true">
      <path className="is-gold" d="M11 48 5 20l18 11L38 9l15 22 18-11-6 28Z" />
      <path className="is-band" d="M10 44h56v13H10Z" />
      <circle className="is-gem" cx="38" cy="50.5" r="4" />
      <circle className="is-tip" cx="5.5" cy="18" r="4" />
      <circle className="is-tip" cx="38" cy="7" r="5" />
      <circle className="is-tip" cx="70.5" cy="18" r="4" />
    </svg>
  );
}

/** The elite door's mark while the boss isn't known: a small spiked star */
function EliteIcon() {
  return (
    <svg className="babel-spire__face" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2.5l2.6 6.2 6.7.6-5.1 4.4 1.6 6.6L12 16.8l-5.8 3.5 1.6-6.6-5.1-4.4 6.7-.6z" />
    </svg>
  );
}

export function CrownIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      className={`babel-crown ${className}`}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8z" />
    </svg>
  );
}

/** Ten small squares: the floors in the game's bar */
export function BabelDots({ floor, elite = false }: { floor: number; elite?: boolean }) {
  return (
    <span className="babel-dots" aria-hidden="true">
      {Array.from({ length: FLOORS }, (_, i) => i + 1).map((f) => (
        <span
          key={f}
          className={
            f < floor
              ? "is-done"
              : f === floor
                ? `is-now ${elite ? "is-elite" : ""}`
                : f === BOSS_FLOOR
                  ? "is-boss"
                  : ""
          }
        />
      ))}
    </span>
  );
}
