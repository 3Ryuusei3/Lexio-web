import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import BabelTower from "../../atoms/BabelTower";
import { skyGround } from "../../scenes/babelSkies";
import BabelSky from "../../atoms/BabelSky";
import useBabelStore, { type BabelPhase } from "../../store/useBabelStore";
import { useClimbing } from "../../modes/babel/climbing";
import { BOSS_FLOOR, stopAfter, towerLevel } from "../../modes/babel/floors";
import { preloadSfx, sfx, sfxAt } from "../../utils/sfx";

/** Where the climb starts from (a reload or a saved run opened in the
 *  antesala comes from none of them: no climb again) */
const FROM: BabelPhase[] = ["choice", "shop", "event", "summary", "score"];

/** Build: the storeys land one by one, the whole tower in sight; down to
 *  floor 1; it is marked; out.
 *  Climb: still where you are, the way up, the next floor (or stop) lit,
 *  out. Won: the floor played, close; it is won; out.
 *  Lost: the floor played, close; it fills up as far as it got; it falls
 *  short (up); out.
 *  (lit, once the camera has stopped, 300 + 1100 ms and a bit: drawing it is
 *  the heavy moment on a slow phone; won: then the floor fills up, 1 s) */
const STEPS = {
  build: { up: 1500, lit: 2650, out: 3700, end: 3900 },
  climb: { up: 300, lit: 1450, out: 2450, end: 2650 },
  won: { up: null, lit: 500, out: 2200, end: 2400 },
  lost: { up: null, lit: 400, out: 3800, end: 4000 },
};
/** Build: when a storey hits the ground (babel-climb-land, babelTower.scss),
 *  the first one and each one after it; the shops and the event too */
const LAND_MS = 400;
const LAND_EVERY_MS = 70;
const STOREYS = 13;
/** Lost: the floor, as full as it got, empties */
const SHORT_MS = 1750;
/** Won, lost: the last keys of the floor don't skip it */
const WON_KEYS_MS = 500;
/** Won: the little tiles that fly out of the floor */
const BURST = 12;

/** Only drawn again when what it shows changes, not on every step */
const Tower = memo(BabelTower);

/** While the climb covers the screen, what moves under it stops: the page's
 *  dots, the shop's awning, the event's curtains (babelTower.scss). A class on
 *  the page, not `:has()`: that one made the browser look at every element
 *  again on each step, and slow phones stuttered */
const cover = (on: boolean) =>
  document.documentElement.classList.toggle("is-climbing", on);

type Kind = keyof typeof STEPS;
type Step = "hold" | "up" | "lit" | "short" | "out";
interface Show {
  kind: Kind;
  /** The floor just passed */
  floor: number;
  /** Climb: up to the shop / the event over it, or from there on */
  stop?: "to" | "from";
  /** Lost: the floor's points and the ones it asked for */
  points?: number;
  goal?: number;
}

const BUILD: Show = { kind: "build", floor: 1 };

/**
 * The tower, over the whole screen. When a run starts, over its welcome,
 * `build`: it goes up storey by storey and the camera comes down to floor 1.
 * Then, twice for each floor:
 * - `won`, from the board to the floor's points: the floor just played, close,
 *   turns yellow.
 * - `climb`, each time you go up: to the shop or the event over that floor
 *   (they open once it is over), or to the next floor (the antesala). The
 *   camera follows and the place you get to lights up.
 * And `lost`, from the board to the end, when the tower wins (asked for by
 * the user): the floor fills up as far as its goal was reached, and goes out.
 * A tap or a key skips it. Each screen of a room plays its own. `hold`: a
 * window is open over it (the card chosen): it waits until it closes.
 */
export default function BabelClimb({ hold }: { hold: boolean }) {
  const { t } = useTranslation();
  // What to show, and the floor it starts from
  // (a run that starts before this has loaded: its welcome is already up)
  const bossId = useBabelStore((s) => s.bossId);
  const [show, setShow] = useState<Show | null>(() =>
    useBabelStore.getState().welcome ? BUILD : null,
  );
  const [step, setStep] = useState<Step>("hold");

  const play = useCallback((next: Show | null) => {
    // (at once, before the screen under it appears)
    useClimbing.setState({ on: next !== null });
    cover(next !== null);
    setStep("hold");
    setShow(next);
  }, []);

  useEffect(() => {
    if (useBabelStore.getState().welcome) cover(true);
    const stop = useBabelStore.subscribe((s, prev) => {
      // A run's welcome comes up, or goes (a room's host has started already)
      if (s.welcome !== prev.welcome) return play(s.welcome ? BUILD : null);
      if (s.phase === prev.phase) return;
      const sameRun = s.startedAt === prev.startedAt;
      if (
        sameRun &&
        prev.phase === "floor" &&
        s.phase === "score" &&
        !s.bonusFloor
      )
        play({ kind: "won", floor: s.floor });
      else if (sameRun && prev.phase === "floor" && s.phase === "finished" && !s.won) {
        const { points = 0, goal = 0 } = s.results[s.results.length - 1] ?? {};
        play(points < goal ? { kind: "lost", floor: s.floor, points, goal } : null);
      }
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
      cover(false);
    };
  }, [play]);

  // (from `show` itself, not its kind: a climb that starts over another one,
  // a quick captain in a room, takes its own time)
  useEffect(() => {
    if (!show || hold) return;
    const { kind } = show;
    const at = STEPS[kind];
    const startedAt = Date.now();
    const timers = [
      setTimeout(() => setStep("lit"), at.lit),
      setTimeout(() => {
        setStep("out");
        cover(false);
      }, at.out),
      setTimeout(() => play(null), at.end),
    ];
    if (kind === "lost") timers.push(setTimeout(() => setStep("short"), SHORT_MS));
    if (at.up !== null)
      timers.push(
        setTimeout(() => {
          setStep("up");
          sfx("climb", { volume: 0.5 });
        }, at.up),
      );
    // What is heard: the storeys as they land, the floor as it fills up, the
    // place you get to as it is marked
    const quiet =
      kind === "won"
        ? // (an elite floor has its own fanfare)
          sfxAt([at.lit, "floorWon", { volume: useBabelStore.getState().eliteReward ? 0.35 : 0.6 }])
        : kind === "lost"
          ? // (the end's own sound is under it)
            () => {}
        : sfxAt(
            ...(kind === "build"
              ? Array.from({ length: STOREYS }, (_, i): [number, "storey", { volume: number; rate: number }] => [
                  LAND_MS + i * LAND_EVERY_MS,
                  "storey",
                  { volume: 0.28 + i * 0.01, rate: 0.8 + i * 0.05 },
                ])
              : []),
            [at.lit, "arrive", { volume: 0.5, rate: show.floor + 1 >= BOSS_FLOOR && show.stop !== "to" ? 0.75 : 1 }],
          );
    // (the key that skips it must not press the button under it)
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      if ((kind === "won" || kind === "lost") && Date.now() - startedAt < WON_KEYS_MS) return;
      play(null);
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      timers.forEach(clearTimeout);
      quiet();
      window.removeEventListener("keydown", onKey, true);
    };
  }, [show, hold, play]);

  useEffect(() => preloadSfx("storey", "floorWon", "arrive", "climb"), []);

  // Build: from how far the whole tower fits, its foot near the bottom
  const cameraRef = useRef<HTMLDivElement>(null);
  const building = show?.kind === "build";
  useLayoutEffect(() => {
    const camera = cameraRef.current;
    if (!camera || !building) return;
    const tower = camera.querySelector<HTMLElement>(".babel-spire");
    if (!tower) return;
    const height = tower.offsetHeight;
    const scale = Math.min(1, (window.innerHeight * 0.8) / height);
    // (floor 1's middle is on the line at 58 %, half a storey over the foot)
    const foot =
      (scale * (tower.lastElementChild as HTMLElement).offsetHeight) / 2;
    const y = window.innerHeight * (0.92 - 0.58) - foot;
    camera.style.setProperty("--far", `translateY(${y}px) scale(${scale})`);
  }, [building]);

  if (!show) return null;
  const { floor, stop } = show;
  const perfect = useBabelStore
    .getState()
    .results.some((r) => r.floor === floor && r.perfect && r.passed !== false && !r.bonus);
  const won = show.kind === "won";
  const lost = show.kind === "lost";
  const { points = 0, goal = 1 } = show;
  // (however close it was, it's seen that it didn't get there)
  const share = Math.min(0.92, Math.max(0, points / goal));
  const fell = lost && (step === "short" || step === "out");
  const next = floor + 1;
  const lit = step === "lit" || step === "out";
  const toStop = stop === "to" ? stopAfter(floor) : null;
  // Where the camera starts and where it goes, in storeys (the stops too)
  const from = towerLevel(floor) + (stop === "from" ? 1 : 0);
  const to = toStop ? from + 1 : towerLevel(next);
  // The sign: the floor passed until the place you go to lights up (leaving
  // a stop, none: that was long ago)
  const passedSign = !building && (won || !lit);
  // (on the two things that move, not a variable for the whole tower to inherit)
  const at = building || won || lost || step === "hold" ? from : to;
  // (build: the clouds come down with the camera)
  const sky = building && step === "hold" ? at + 4 : at;
  return createPortal(
    <div
      className={`babel-climb is-${step} ${won ? "is-won" : ""} ${building ? "is-build" : ""} ${lost ? "is-lost" : ""} ${fell ? "is-fell" : ""} ${share > 0.5 ? "is-over" : ""}`}
      onClick={() => play(null)}
      role="presentation"
      style={{ ...skyGround(bossId), ...(lost ? { "--short": `${((1 - share) * 100).toFixed(1)}%` } : {}) } as CSSProperties}
    >
      <BabelSky />
      <span
        className="babel-climb__clouds"
        style={{ transform: `translateY(${sky * 2.4 - 11}rem)` }}
        aria-hidden="true"
      >
        <i />
        <i />
        <i />
        <i />
      </span>
      <div className="babel-climb__camera" ref={cameraRef}>
        <div
          className="babel-climb__lift"
          // (that floor's middle on the line at 42 %)
          style={{ transform: `translateY(calc(${at - 0.5} * var(--pitch)))` }}
        >
          <Tower
            floor={floor}
            passed={building || lost ? false : !won || lit}
            lost={fell}
            rising={building && !lit}
            quiet={won || !lit}
            atStop={toStop ? floor : undefined}
            className="babel-climb__tower"
          />
        </div>
        {won && lit && (
          <span className="babel-climb__burst" aria-hidden="true">
            {Array.from({ length: BURST }, (_, i) => (
              <i
                key={i}
                style={
                  {
                    "--a": `${(360 / BURST) * i + (i % 2) * 9}deg`,
                  } as CSSProperties
                }
              />
            ))}
          </span>
        )}
      </div>
      <span className="babel-climb__sign">
        {fell && (
          <>
            <strong className="screen-ribbon screen-ribbon--pink">{t("common.missing", { n: goal - points })}</strong>
            <span className="babel-climb__short">
              {t(floor >= BOSS_FLOOR ? "babel.summary.failedBoss" : "babel.summary.failed", { floor, points, goal })}
            </span>
          </>
        )}
        {!lost && (lit || (!won && !building && stop !== "from")) && (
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
              ? t(perfect ? "babel.choice.perfect" : "babel.choice.title", { floor })
              : building
                ? t("babel.ante.title", { floor })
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
