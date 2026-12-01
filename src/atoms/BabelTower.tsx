import { Fragment } from "react";
import { useTranslation } from "react-i18next";

import useBabelStore from "../store/useBabelStore";

import {
  BOSS_FLOOR,
  EVENT_AFTER_FLOORS,
  FLOORS,
  SHOP_AFTER_FLOORS,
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
        const cls = [
          "babel-tower__floor",
          done && "is-done",
          now && (lost ? "is-lost" : "is-now"),
          next && "is-next",
          f === BOSS_FLOOR && !done && !now && "is-boss",
        ]
          .filter(Boolean)
          .join(" ");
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
            <span className={cls}>
              {f === BOSS_FLOOR ? <CrownIcon /> : f}
              {next && <span className="babel-tower__next" aria-hidden="true">▲</span>}
            </span>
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
export function BabelDots({ floor }: { floor: number }) {
  return (
    <span className="babel-dots" aria-hidden="true">
      {Array.from({ length: FLOORS }, (_, i) => i + 1).map((f) => (
        <span
          key={f}
          className={
            f < floor
              ? "is-done"
              : f === floor
                ? "is-now"
                : f === BOSS_FLOOR
                  ? "is-boss"
                  : ""
          }
        />
      ))}
    </span>
  );
}
