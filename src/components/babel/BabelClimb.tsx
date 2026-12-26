import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import BabelTower from "../../atoms/BabelTower";
import useBabelStore, { type BabelPhase } from "../../store/useBabelStore";
import { useClimbing } from "../../modes/babel/climbing";
import { BOSS_FLOOR, stopAfter, towerLevel } from "../../modes/babel/floors";
import { sfx } from "../../utils/sfx";

/** Where the climb starts from (a reload or a saved run opened in the
 *  antesala comes from none of them: no climb again) */
const FROM: BabelPhase[] = ["choice", "shop", "event", "summary", "score"];

/** Climb: still where you are, the way up, the next floor (or stop) lit,
 *  out. Won: the floor played, close; it is won; out */
const STEPS = {
  climb: { up: 250, lit: 1000, out: 1750, end: 1950 },
  won: { up: null, lit: 450, out: 1450, end: 1650 },
};
/** Won: the last keys of the floor don't skip it */
const WON_KEYS_MS = 500;
/** Won: the little tiles that fly out of the floor */
const BURST = 12;

type Kind = keyof typeof STEPS;
type Step = "hold" | "up" | "lit" | "out";
interface Show {
  kind: Kind;
  /** The floor just passed */
  floor: number;
  /** Climb: up to the shop / the event over it, or from there on */
  stop?: "to" | "from";
}

/**
 * The tower, over the whole screen, twice for each floor:
 * - `won`, from the board to the floor's points: the floor just played, close,
 *   turns yellow.
 * - `climb`, each time you go up: to the shop or the event over that floor
 *   (they open once it is over), or to the next floor (the antesala). The
 *   camera follows and the place you get to lights up.
 * A tap or a key skips it. Each screen of a room plays its own. `hold`: a
 * window is open over it (the card chosen): it waits until it closes.
 */
export default function BabelClimb({ hold }: { hold: boolean }) {
  const { t } = useTranslation();
  // What to show, and the floor it starts from
  const [show, setShow] = useState<Show | null>(null);
  const [step, setStep] = useState<Step>("hold");

  const play = useCallback((next: Show | null) => {
    // (at once, before the screen under it appears)
    useClimbing.setState({ on: next !== null });
    setStep("hold");
    setShow(next);
  }, []);

  useEffect(() => {
    const stop = useBabelStore.subscribe((s, prev) => {
      if (s.phase === prev.phase) return;
      const sameRun = s.startedAt === prev.startedAt;
      if (sameRun && prev.phase === "floor" && s.phase === "score" && !s.bonusFloor)
        play({ kind: "won", floor: s.floor });
      else if (
        sameRun &&
        s.phase === "next" &&
        FROM.includes(prev.phase) &&
        s.floor + 1 <= BOSS_FLOOR
      )
        play({
          kind: "climb",
          floor: s.floor,
          stop: s.visitedStops.includes(s.floor) ? "from" : undefined,
        });
      else if (
        sameRun &&
        (s.phase === "shop" || s.phase === "event") &&
        FROM.includes(prev.phase)
      )
        play({ kind: "climb", floor: s.floor, stop: "to" });
      else play(null);
    });
    return () => {
      stop();
      useClimbing.setState({ on: false });
    };
  }, [play]);

  const kind = show?.kind;
  const playing = show !== null && !hold;
  useEffect(() => {
    if (!playing || !kind) return;
    const at = STEPS[kind];
    const startedAt = Date.now();
    const timers = [
      setTimeout(() => setStep("lit"), at.lit),
      setTimeout(() => setStep("out"), at.out),
      setTimeout(() => play(null), at.end),
    ];
    if (at.up !== null)
      timers.push(
        setTimeout(() => {
          setStep("up");
          sfx("climb", { volume: 0.5 });
        }, at.up),
      );
    // (the key that skips it must not press the button under it)
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      if (kind === "won" && Date.now() - startedAt < WON_KEYS_MS) return;
      play(null);
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      timers.forEach(clearTimeout);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [playing, kind, play]);

  if (!show) return null;
  const { floor, stop } = show;
  const won = kind === "won";
  const next = floor + 1;
  const lit = step === "lit" || step === "out";
  const toStop = stop === "to" ? stopAfter(floor) : null;
  // Where the camera starts and where it goes, in storeys (the stops too)
  const from = towerLevel(floor) + (stop === "from" ? 1 : 0);
  const to = toStop ? from + 1 : towerLevel(next);
  // The sign: the floor passed until the place you go to lights up (leaving
  // a stop, none: that was long ago)
  const passedSign = won || !lit;
  return createPortal(
    <div
      className={`babel-climb is-${step} ${won ? "is-won" : ""}`}
      style={{ "--at": won || step === "hold" ? from : to } as CSSProperties}
      onClick={() => play(null)}
      role="presentation"
    >
      <span className="babel-climb__clouds" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </span>
      <div className="babel-climb__camera">
        <BabelTower
          floor={floor}
          passed={!won || lit}
          quiet={won || !lit}
          atStop={toStop ? floor : undefined}
          className="babel-climb__tower"
        />
        {won && lit && (
          <span className="babel-climb__burst" aria-hidden="true">
            {Array.from({ length: BURST }, (_, i) => (
              <i key={i} style={{ "--a": `${(360 / BURST) * i + (i % 2) * 9}deg` } as CSSProperties} />
            ))}
          </span>
        )}
      </div>
      <span className="babel-climb__sign">
        {(lit || (!won && stop !== "from")) && (
          <strong
            key={passedSign ? "done" : "next"}
            className={`screen-ribbon ${
              passedSign
                ? "screen-ribbon--green"
                : toStop
                  ? `screen-ribbon--${toStop === "event" ? "event" : "babel"}`
                  : next >= BOSS_FLOOR
                    ? "screen-ribbon--boss"
                    : "screen-ribbon--babel"
            }`}
          >
            {passedSign
              ? t("babel.choice.title", { floor })
              : toStop
                ? t(`babel.${toStop}.title`)
                : next >= BOSS_FLOOR
                  ? t("babel.ante.boss")
                  : t("babel.ante.title", { floor: next })}
          </strong>
        )}
      </span>
    </div>,
    document.body,
  );
}
