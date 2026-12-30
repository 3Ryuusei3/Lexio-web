/**
 * What a level (or a floor) gave, as a sum: a line for the words, one for each
 * thing besides, all the numbers in one column, and the total under them; and
 * apart, below, the game's score with it. (Asked for by the user: with the
 * words' points in their box's title, the rest in little boxes and the total
 * beside the score, nobody saw what added up to what.)
 */
import type { ReactNode } from "react";

import BabelPanel from "./BabelPanel";
import Chevron from "./Chevron";
import CountUp from "./CountUp";
import releaseFocus from "../utils/releaseFocus";
import type { PointsExtra } from "./PointsExtras";

export default function PointsSheet({
  title,
  items,
  multiplier,
  totalLabel,
  total,
  scoreLabel,
  scoreBefore,
  score,
  shown,
  settled,
  instant,
}: {
  title: string;
  /** The lines, the words' first */
  items: PointsExtra[];
  /** BABEL: the line that multiplies them all, after them */
  multiplier?: { label: string; detail: string; value: string; onOpen: () => void };
  totalLabel: string;
  total: number;
  scoreLabel: string;
  scoreBefore: number;
  score: number;
  /** How many lines are seen (the multiplier, one more; the total and the
   *  score, the last): the rest keep their room */
  shown: number;
  /** All counted: its lines can be opened */
  settled: boolean;
  /** The numbers don't count up */
  instant: boolean;
}) {
  const summed = shown > items.length + (multiplier ? 1 : 0);
  return (
    <div className="points-sheet">
      <BabelPanel label={title} className="points-sheet__panel">
        <ul className="points-sheet__lines">
          {items.map((x, i) => (
            <li
              key={x.key}
              data-key={x.key}
              className={`points-extras__item ${x.good ? "is-good" : ""} ${i >= shown ? "is-pending" : ""}`}
              aria-hidden={i >= shown || undefined}
            >
              <Line label={x.label} detail={x.detail} onOpen={x.onOpen} settled={settled}>
                {i >= shown ? "+0" : <CountUp to={x.value} instant={instant} signed />}
              </Line>
            </li>
          ))}
          {multiplier && (
            <li className={`points-extras__item points-sheet__mult ${shown > items.length ? "" : "is-pending"}`}>
              <Line label={multiplier.label} detail={multiplier.detail} onOpen={multiplier.onOpen} settled={settled}>
                {multiplier.value}
              </Line>
            </li>
          )}
        </ul>
        <p className={`points-bar points-sheet__total ${summed ? "" : "is-pending"}`} aria-hidden={!summed || undefined}>
          <span>{totalLabel}</span>
          <b>{summed ? <CountUp to={total} instant={instant} signed /> : "+0"}</b>
        </p>
      </BabelPanel>
      <p className={`points-bar points-sheet__score ${summed ? "" : "is-pending"}`} aria-label={`${scoreLabel}: ${score}`}>
        <span>{scoreLabel}</span>
        <b>{summed ? <CountUp to={score} from={scoreBefore} instant={instant} /> : "0"}</b>
      </p>
    </div>
  );
}

/** A line: its name and number; with an arrow by the name, it opens */
function Line({
  label,
  detail,
  onOpen,
  settled,
  children,
}: {
  label: string;
  detail?: string;
  onOpen?: () => void;
  /** (until all is counted a tap only skips it) */
  settled: boolean;
  children: ReactNode;
}) {
  const content = (
    <>
      <span>
        {label} {onOpen && <Chevron width={4.5} />} {detail && <small>{detail}</small>}
      </span>
      <b>{children}</b>
    </>
  );
  return onOpen ? (
    <button
      type="button"
      className="points-sheet__line"
      onClick={settled ? (e) => (releaseFocus(e), onOpen()) : undefined}
      aria-haspopup="dialog"
    >
      {content}
    </button>
  ) : (
    <div className="points-sheet__line">{content}</div>
  );
}
