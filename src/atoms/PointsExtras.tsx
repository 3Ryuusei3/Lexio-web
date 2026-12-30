/**
 * What a round gave besides its words: phones, a row of small tiles;
 * computers, a panel with a line each. All alike (no colour per kind:
 * asked for by the user); only the perfect one is green.
 */
import type { ReactNode } from "react";

import useMobileLayout from "../hooks/useMobileLayout";
import BabelPanel from "./BabelPanel";
import CountUp from "./CountUp";

export interface PointsExtra {
  key: string;
  label: string;
  /** Computers: a few words more, under its name */
  detail?: string;
  value: number;
  /** Without its "+" (a whole level's points) */
  plain?: boolean;
  good?: boolean;
  /** What was missing */
  bad?: boolean;
  /** Tapped, it tells where it comes from (PointsSheet: an arrow by its name) */
  onOpen?: () => void;
}

export default function PointsExtras({
  items,
  title,
  tiles = false,
  shown = items.length,
  instant = true,
}: {
  items: PointsExtra[];
  title?: ReactNode;
  /** Tiles on computers too */
  tiles?: boolean;
  /** How many are shown (the rest keep their room) */
  shown?: number;
  /** Their numbers don't count up */
  instant?: boolean;
}) {
  const isMobile = useMobileLayout();
  const asTiles = tiles || isMobile;
  const list = (
    <ul className={`points-extras ${asTiles ? "points-extras--tiles" : ""}`}>
      {items.map((x, i) => {
        const pending = i >= shown;
        return (
          <li
            key={x.key}
            data-key={x.key}
            className={`points-extras__item ${x.good ? "is-good" : ""} ${x.bad ? "is-bad" : ""} ${pending ? "is-pending" : ""}`}
            aria-hidden={pending || undefined}
          >
            <span>
              {x.label}
              {!asTiles && x.detail && <small>{x.detail}</small>}
            </span>
            <b>{pending ? "+0" : <CountUp to={x.value} instant={instant} signed={!x.plain} />}</b>
          </li>
        );
      })}
    </ul>
  );
  return asTiles ? (
    list
  ) : (
    <BabelPanel label={title} className="points-extras__panel">
      {list}
    </BabelPanel>
  );
}

/** At the foot: what it all gave and the game's score with it */
export function PointsBar({
  gained,
  note,
  label,
  from,
  score,
  shown = true,
  instant = true,
}: {
  gained: number;
  note?: string;
  label: string;
  from: number;
  score: number;
  shown?: boolean;
  instant?: boolean;
}) {
  return (
    <div className={`points-bar ${shown ? "" : "is-pending"}`} aria-hidden={!shown || undefined}>
      <b>
        {shown ? <CountUp to={gained} instant={instant} signed /> : "+0"}
        {note && <small>{note}</small>}
      </b>
      <span>
        {label}
        <strong>{shown ? <CountUp to={score} from={from} instant={instant} /> : "0"}</strong>
      </span>
    </div>
  );
}
