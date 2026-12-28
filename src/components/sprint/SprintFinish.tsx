/**
 * SPRINT's end, before the points (asked for by the user; alone and
 * COOPERATIVO: VERSUS goes to its podium): the game run again along the
 * page's own track. The tile goes under an arch per level and stops as far
 * as it got; a flag stands where the record was. Calm, as INFINITO's walk:
 * nothing flashes nor spins. Once per game; a tap or a key skips it.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import { laneScore, type Lane } from "../../modes/sprint/engine";
import { finishMs, finishOf, runEase, runWhen, seenAt, type TrackView } from "../../modes/sprint/finish";
import { isSmall } from "../../scenes/draw";
import { sceneOf } from "../../scenes/scenes";
import type { SprintBest } from "../../store/useSprintStore";
import { sfxAt } from "../../utils/sfx";
import { fmt } from "./parts";

const START_MS = 350;
/** To read the sign, once it has stopped */
const READ_MS = 1500;
const FRAMES = 40;

/** The page's track (scenes.ts, sprint), seen from the tile */
function trackOf(w: number, h: number): TrackView & { width: number } {
  const [end, near, away] = isSmall(w) ? [0.62, 2.6, 0.7] : [0.5, 1.5, 0.34];
  const foot = isSmall(w) ? 0.79 : 0.84;
  const eye = end - (away * (1 - end)) / (near - away);
  return {
    eye: eye * h,
    foot: foot * h,
    far: (foot - eye) / (end - eye) - 1,
    width: (away + ((near - away) * (foot - end)) / (1 - end)) * w,
  };
}

/** Something on the track: it comes with the run */
function OnTrack({
  at,
  end,
  ms,
  view,
  className,
  children,
}: {
  at: number;
  end: number;
  ms: number;
  view: TrackView;
  className: string;
  children?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const frames = Array.from({ length: FRAMES + 1 }, (_, i) => {
      const { scale, y, opacity } = seenAt(at - end * runEase(i / FRAMES), view);
      return { transform: `translateY(${y.toFixed(1)}px) scale(${scale.toFixed(4)})`, opacity };
    });
    const run = ref.current?.animate(frames, { duration: ms, delay: START_MS, fill: "both" });
    return () => run?.cancel();
  }, [at, end, ms, view]);
  // (the nearer, the more in front)
  return (
    <div ref={ref} className={`sprint-run__on ${className}`} style={{ zIndex: 100 - Math.round(at * 4) }}>
      {children}
    </div>
  );
}

export default function SprintFinish({
  lane,
  best,
  record,
  group,
  onDone,
}: {
  lane: Lane;
  /** The record before this game (COOPERATIVO: the group's) */
  best: SprintBest | null;
  record: boolean;
  group: boolean;
  onDone: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [{ w, h }] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  // (as it was when it ended)
  const [{ score, run }] = useState(() => {
    const total = laneScore(lane);
    return { score: total, run: finishOf(lane, total, best) };
  });
  const view = useMemo(() => trackOf(w, h), [w, h]);
  // (our own drawing: nothing in it comes from outside)
  const sky = useMemo(() => sceneOf("sprint").draw(w, h, "sprint-run"), [w, h]);
  const ms = finishMs(lane.level);
  const stopAt = START_MS + ms * 0.9;
  const total = START_MS + ms + READ_MS;
  const [level, setLevel] = useState(1);
  const [there, setThere] = useState(false);
  // (the flag left behind: the tile takes its colour right then)
  const [past, setPast] = useState(false);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const when = (at: number) => START_MS + ms * runWhen(at / run.end);
    const passes = run.gates.map((g) => ({ ...g, ms: when(g.at) }));
    const flagAt = run.flag?.beaten ? when(run.flag.at) : stopAt;
    const ids = [
      setTimeout(() => setPast(true), flagAt),
      ...passes.map((g) => setTimeout(() => setLevel(g.level), g.ms)),
      setTimeout(() => setThere(true), stopAt),
      setTimeout(() => done.current(), total),
    ];
    const quiet = sfxAt(
      ...passes.map((g, i): [number, "step", object] => [g.ms, "step", { volume: 0.7, rate: Math.min(1.7, 1 + i * 0.06) }]),
      ...(flagAt < stopAt ? [[flagAt, "goal", { volume: 0.6 }] as [number, "goal", object]] : []),
      [stopAt, record ? "podium" : "gameover"],
    );
    // (Enter would press the button under it, still unseen)
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) done.current();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      ids.forEach(clearTimeout);
      quiet();
      window.removeEventListener("keydown", onKey, true);
    };
  }, [run, ms, stopAt, total, record]);

  const on = { end: run.end, ms, view };
  const points = fmt(score, i18n.language);
  const short = best ? best.score - score : 0;
  const starts = [0, ...run.gates.map((g) => g.at), run.next.at];
  return createPortal(
    <div
      className={`level-cross sprint-run ${there ? "is-there" : ""} ${past ? "is-past" : ""} ${record ? "is-record" : ""}`}
      role="presentation"
      onClick={() => done.current()}
      style={
        {
          "--foot": `${view.foot}px`,
          "--track": `${view.width}px`,
          "--sign-at": `${stopAt}ms`,
          "--total": `${total}ms`,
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
      <div className="sprint-run__track" aria-hidden="true">
        {/* Halfway between arches, only their line on the ground */}
        {starts.slice(1).map((at, i) => (
          <OnTrack key={at} at={(at + starts[i]) / 2} className="sprint-run__line" {...on} />
        ))}
        {[...run.gates, run.next].map((g) => (
          <OnTrack key={g.level} at={g.at} className={`sprint-run__gate ${g === run.next ? "is-next" : ""}`} {...on}>
            <b>{t("sprint.level", { n: g.level })}</b>
          </OnTrack>
        ))}
        {run.flag && (
          <OnTrack at={run.flag.at} className="sprint-run__flag" {...on}>
            <b>{t("sprint.flag")}</b>
          </OnTrack>
        )}
        <div className="sprint-run__me">
          <b>
            <span key={level}>{level}</span>
          </b>
        </div>
      </div>
      <div className="level-cross__sign" role="status">
        <b>{record ? t("sprint.newRecord") : t("sprint.level", { n: lane.level })}</b>
        <span>
          {record
            ? t("sprint.runRecord", { n: lane.level, points })
            : short > 0
              ? t(group ? "sprint.runShortGroup" : "sprint.runShort", { points, n: fmt(short, i18n.language) })
              : t("sprint.runPoints", { points })}
        </span>
      </div>
    </div>,
    document.body,
  );
}
