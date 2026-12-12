import { Fragment } from "react";
import { useTranslation } from "react-i18next";

import useBabelStore from "../store/useBabelStore";
import BossIcon from "./BossIcon";

import {
  BOSS_FLOOR,
  ELITE_FLOORS,
  EVENT_AFTER_FLOORS,
  FLOORS,
  SHOP_AFTER_FLOORS,
  eliteTier,
} from "../modes/babel/floors";

interface Props {
  /** Floor being played or just passed */
  floor: number;
  /** Every floor up to `floor` is done (between floors, end of a won run) */
  passed?: boolean;
  /** The run ended on `floor` */
  lost?: boolean;
  /** No shops (Purista): their stops aren't drawn */
  noShop?: boolean;
  /** At the stop after this floor (shop / event screen) */
  atStop?: number;
  className?: string;
}

/** The tower: ten floors, the current one bigger; shops dashed, boss crowned */
export default function BabelTower({
  floor,
  passed = false,
  lost = false,
  noShop = false,
  atStop,
  className = "",
}: Props) {
  const { t } = useTranslation();
  // Stops you went through stay on the tower (even with Purista later)
  const visitedStops = useBabelStore((s) => s.visitedStops);
  // Crossroads: the floors played elite, and the path chosen for the next
  const results = useBabelStore((s) => s.results);
  const eliteNow = useBabelStore((s) => s.elite);
  const eliteNext = useBabelStore((s) => s.eliteNext);
  // The run's boss: its face on floor 10 and, smaller, on its elites
  const bossId = useBabelStore((s) => s.bossId);
  return (
    <div
      className={`babel-tower ${className}`}
      role="img"
      aria-label={t("babel.floorOf", { floor })}
    >
      {Array.from({ length: FLOORS }, (_, i) => i + 1).map((f) => {
        const done = f < floor || (passed && f === floor);
        const now = f === floor && !passed;
        // Between floors: the one you go up to next
        const next = passed && !lost && f === floor + 1;
        const fork = ELITE_FLOORS.includes(f);
        const state = [
          done && "is-done",
          now && (lost ? "is-lost" : "is-now"),
          next && "is-next",
          f === BOSS_FLOOR && !done && !now && "is-boss",
        ];
        const cls = ["babel-tower__floor", ...state].filter(Boolean).join(" ");
        // Crossroads: two thin lanes, the elite one over the normal one. Played:
        // the lane taken lit, the other off; next: the one chosen (both
        // while none is)
        const elitePath = !fork
          ? null
          : done
            ? results.some((r) => r.floor === f && r.elite)
            : now
              ? eliteNow
              : next
                ? eliteNext
                : null;
        const lane = (isElite: boolean) => {
          const off = elitePath !== null && elitePath !== isElite;
          return (
            <span
              className={[
                "babel-tower__floor",
                "babel-tower__lane",
                isElite && "babel-tower__lane--elite",
                ...(off ? ["is-off"] : state),
              ]
                .filter(Boolean)
                .join(" ")}
            >
              {isElite ? (
                bossId ? (
                  <BossIcon bossId={bossId} level={eliteTier(f)} className="babel-tower__face" />
                ) : (
                  <EliteIcon />
                )
              ) : (
                f
              )}
            </span>
          );
        };
        // A small stop after some floors: shop or event
        const stop = SHOP_AFTER_FLOORS.includes(f)
          ? "shop"
          : EVENT_AFTER_FLOORS.includes(f)
            ? "event"
            : null;
        const here = atStop === f;
        const visited = !here && (visitedStops.includes(f) || (floor > f && !visitedStops.length));
        // Purista: the shops still to come stay, crossed out (closed)
        const closed = stop === "shop" && noShop && !visited && !here;
        const stopCls = stop && [
          "babel-tower__stop",
          `is-${stop}`,
          here ? "is-here" : visited ? "is-done" : closed ? "is-closed" : "",
        ]
          .filter(Boolean)
          .join(" ");
        return (
          <Fragment key={f}>
            {fork ? (
              <span
                className={`babel-tower__fork ${next ? "is-next" : ""} ${
                  next && elitePath === null ? "is-open" : ""
                }`}
                title={t("babel.path.title", { floor: f })}
              >
                {lane(true)}
                {lane(false)}
                {next && <span className="babel-tower__next" aria-hidden="true">▼</span>}
              </span>
            ) : (
              <span className={cls}>
                {f === BOSS_FLOOR ? (
                  bossId ? (
                    <BossIcon bossId={bossId} level={2} className="babel-tower__face" />
                  ) : (
                    <CrownIcon />
                  )
                ) : (
                  f
                )}
                {next && <span className="babel-tower__next" aria-hidden="true">▼</span>}
              </span>
            )}
            {stop && (
              <span
                className={stopCls!}
                title={`${t(`babel.stops.${stop}`)}${
                  visited
                    ? ` · ${t("babel.stops.visited")}`
                    : closed
                      ? ` · ${t("babel.stops.closed")}`
                      : ""
                }`}
              >
                {visited ? (
                  // Visited: a thick tick, upright inside the turned square
                  <svg className="babel-tower__tick" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M5 12.5 10 17.5 19 7" />
                  </svg>
                ) : (
                  <span>{stop === "shop" ? "$" : "?"}</span>
                )}
              </span>
            )}
          </Fragment>
        );
      })}
    </div>
  );
}

/** The elite lane's mark: a small spiked star */
function EliteIcon() {
  return (
    <svg className="babel-tower__elite" viewBox="0 0 24 24" aria-hidden="true">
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
