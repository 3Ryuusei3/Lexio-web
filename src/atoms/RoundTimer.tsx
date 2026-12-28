import { useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import LifelineIcon from "./LifelineIcon";

interface RoundTimerProps {
  timeLeft: number;
  /** Time left, 100 → 0 */
  percentage: number;
  /** Round start (local ms) and length: the ring moves on its own */
  startedAt: number;
  durationMs: number;
  RUNNING_OUT_OF_TIME_PERCENTAGE: number;
  /** When the hidden letters show up: the ring turns yellow */
  SHOW_LETTERS_PERCENTAGE: number;
  /** Phones: tapping the clock does what the back button does */
  onClick?: () => void;
  clickLabel?: string;
  /** BABEL: the clock is stopped for a while (Congelar) */
  frozen?: boolean;
  /** BABEL Reloj roto: only the ring, no seconds */
  hideSeconds?: boolean;
  /** Every word found: the clock stops where it was */
  stopped?: boolean;
  /** A mark on the ring (when the challenges' letters show): still to
   *  come, or gone */
  mark?: { pct: number; state: "pending" | "hit" | "missed" };
  /** SALVAVIDAS given (modes/lifeline): its little sign, for a moment */
  lifeline?: boolean;
}

const R = 44;

/** How often the ring moves: four times a second in a normal round (less
 *  than a pixel each time), more often in a very short one */
const ringTickMs = (durationMs: number) => Math.min(250, Math.max(50, durationMs / 300));

/**
 * Round clock: a ring that empties clockwise around the seconds left. Cyan,
 * then yellow once the letters are revealed, pink at the end.
 */
export default function RoundTimer({
  timeLeft,
  percentage,
  startedAt,
  durationMs,
  RUNNING_OUT_OF_TIME_PERCENTAGE,
  SHOW_LETTERS_PERCENTAGE,
  onClick,
  clickLabel,
  frozen = false,
  hideSeconds = false,
  stopped = false,
  mark,
  lifeline = false,
}: RoundTimerProps) {
  const { t } = useTranslation();
  const seconds = Math.max(0, Math.ceil(timeLeft / 1000));
  const tone =
    percentage < RUNNING_OUT_OF_TIME_PERCENTAGE
      ? "late"
      : percentage < SHOW_LETTERS_PERCENTAGE
        ? "mid"
        : "ok";


  // Last 10 seconds: a beat every second (the key restarts the animation)
  // and a warning under the clock
  const urgent = !frozen && !stopped && seconds > 0 && seconds <= 10;

  return (
    <div
      data-fx-target="clock"
      className={`round-timer round-timer--${tone} ${urgent ? "round-timer--urgent" : ""} ${frozen ? "round-timer--frozen" : ""} ${stopped ? "round-timer--stopped" : ""} ${onClick ? "round-timer--button" : ""}`}
      role={onClick ? "button" : "timer"}
      aria-label={
        onClick && clickLabel
          ? `${clickLabel} · ${t("game.secondsLeft", { count: seconds })}`
          : t("game.secondsLeft", { count: seconds })
      }
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      // Don't close the device keyboard just by touching it
      onMouseDown={onClick ? (e) => e.preventDefault() : undefined}
    >
      {/* (two names for the same beat, one per second: the animation starts
          again without remounting the ring, which flashed its seams) */}
      <div className={`round-timer__beat ${urgent ? `is-beat-${seconds % 2}` : ""}`}>
      <svg className="round-timer__ring" viewBox="0 0 100 100" aria-hidden="true">
        <circle className="round-timer__track" cx="50" cy="50" r={R} />
        {frozen || stopped ? (
          // Stopped: the ring stays where it was
          <circle
            className="round-timer__fill is-frozen"
            cx="50"
            cy="50"
            r={R}
            pathLength={100}
            style={{ strokeDashoffset: 100 - percentage }}
          />
        ) : (
          <RingFill
            key={`${startedAt}-${durationMs}`}
            startedAt={startedAt}
            durationMs={durationMs}
          />
        )}
        {mark && <RingMark pct={mark.pct} state={mark.state} />}
      </svg>
      <span className="round-timer__face">
        <span className={`round-timer__secs ${!hideSeconds && Number(seconds) >= 100 ? "round-timer__secs--long" : ""}`}>
          {hideSeconds ? "?" : seconds}
        </span>
        {frozen && (
          <span className="round-timer__frost" aria-hidden="true">
            ❄︎
          </span>
        )}
        <small className="round-timer__unit">{t("game.secondsShort")}</small>
      </span>
      </div>
      {lifeline && <LifelineSign />}
      {urgent && !hideSeconds && (
        <span className="round-timer__warning" role="status">
          {t("game.lastSecondsWarning")}
        </span>
      )}
    </div>
  );
}

/** SALVAVIDAS: a lifebuoy and its name under the clock, a moment, as its
 *  letters show up in the list (nothing to read: asked for by the user) */
function LifelineSign() {
  const { t } = useTranslation();
  const [gone, setGone] = useState(false);
  if (gone) return null;
  return (
    <span
      className="round-timer__lifeline"
      role="status"
      onAnimationEnd={(e) => e.target === e.currentTarget && setGone(true)}
    >
      <LifelineIcon />
      {t("game.lifeline")}
    </span>
  );
}

/** A notch across the ring where `pct` of the time is left (the ring is
 *  turned −90°: its stroke runs clockwise from the top and its end goes
 *  back towards the top as time runs out, so `pct` left ends at pct·360°
 *  clockwise; it was drawn mirrored, at (1 − pct)·360°) */
function RingMark({ pct, state }: { pct: number; state: "pending" | "hit" | "missed" }) {
  const a = (2 * Math.PI * pct) / 100;
  const at = (r: number) => ({ x: 50 + r * Math.cos(a), y: 50 + r * Math.sin(a) });
  const from = at(R - 9);
  const to = at(R + 9);
  return (
    <line
      className={`round-timer__mark is-${state}`}
      x1={from.x}
      y1={from.y}
      x2={to.x}
      y2={to.y}
    />
  );
}

/**
 * The ring empties in small nudges written straight on the circle (no React
 * render). Not a CSS animation: one of `stroke-dashoffset`, even in steps,
 * asks for a new frame all the time, and the browser drew the whole board
 * again 50–60 times a second in every mode (old phones felt it). It goes by
 * the clock, so it is right after a reload, a late join or a screen that was
 * asleep; full until the clock starts (the letters are still dropping in).
 */
function RingFill({
  startedAt,
  durationMs,
}: {
  startedAt: number;
  durationMs: number;
}) {
  const ref = useRef<SVGCircleElement>(null);
  useLayoutEffect(() => {
    const move = () => {
      const gone = Math.min(1, Math.max(0, (Date.now() - startedAt) / durationMs));
      if (ref.current) ref.current.style.strokeDashoffset = String(100 * gone);
      if (gone >= 1) clearInterval(id);
    };
    const id = setInterval(move, ringTickMs(durationMs));
    move();
    return () => clearInterval(id);
  }, [startedAt, durationMs]);
  return (
    <circle
      ref={ref}
      className="round-timer__fill"
      cx="50"
      cy="50"
      r={R}
      pathLength={100}
    />
  );
}
