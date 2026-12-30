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
  open = true,
  scoreOpen = true,
  bars = false,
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
  /** Its box is there, whole (not yet: its room is kept) */
  open?: boolean;
  /** The game's score is there: it comes in last, counting up */
  scoreOpen?: boolean;
  /** Only its words gave points: no box for one line, that said the total
   *  twice; just the two bars */
  bars?: boolean;
  /** All counted: its lines can be opened */
  settled: boolean;
  /** Nothing comes in nor counts up: all there */
  instant: boolean;
}) {
  // (a piece still to come keeps its room, unseen; then it comes in whole)
  const piece = (on: boolean) => (!on ? "is-pending" : instant ? "" : "is-coming");
  const scoreBar = (
    <p className={`points-bar points-sheet__score ${piece(scoreOpen)}`} aria-label={`${scoreLabel}: ${score}`}>
      <span>{scoreLabel}</span>
      <b>{scoreOpen ? <CountUp to={score} from={scoreBefore} instant={instant} /> : "0"}</b>
    </p>
  );
  if (bars)
    return (
      <div className="points-sheet points-sheet--bars">
        <p className={`points-bar points-sheet__total ${piece(open)}`}>
          <span>{title}</span>
          <b>
            <CountUp to={total} instant signed />
          </b>
        </p>
        {scoreBar}
      </div>
    );
  return (
    <div className="points-sheet">
      <BabelPanel label={title} className={`points-sheet__panel ${piece(open)}`}>
        <ul className="points-sheet__lines">
          {items.map((x) => (
            <li key={x.key} data-key={x.key} className={`points-extras__item ${x.good ? "is-good" : ""}`}>
              <Line label={x.label} detail={x.detail} onOpen={x.onOpen} settled={settled}>
                <CountUp to={x.value} instant signed />
              </Line>
            </li>
          ))}
          {multiplier && (
            <li className="points-extras__item points-sheet__mult">
              <Line label={multiplier.label} detail={multiplier.detail} onOpen={multiplier.onOpen} settled={settled}>
                {multiplier.value}
              </Line>
            </li>
          )}
        </ul>
        <p className="points-bar points-sheet__total">
          <span>{totalLabel}</span>
          <b>
            <CountUp to={total} instant signed />
          </b>
        </p>
      </BabelPanel>
      {scoreBar}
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
