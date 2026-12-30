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
import useMobileLayout from "../../hooks/useMobileLayout";
import useBabelStore, { type BabelPhase, type BabelRunState } from "../../store/useBabelStore";
import { goalPoints } from "../../modes/babel/economy";
import { useClimbing } from "../../modes/babel/climbing";
import { BOSS_FLOOR, stopAfter, towerLevel } from "../../modes/babel/floors";
import { noteWin, preloadSfx, sfx, sfxAt } from "../../utils/sfx";

/** Where the climb starts from (a reload or a saved run opened in the
 *  antesala comes from none of them: no climb again) */
const FROM: BabelPhase[] = ["choice", "shop", "event", "summary", "score"];

/** Build: the storeys land one by one, the whole tower in sight; down to
 *  floor 1; it is marked; out.
 *  Climb: still where you are, the way up, the next floor (or stop) lit,
 *  out. Won: the floor played, close; it is won; out.
 *  Lost: the floor played, close; it fills up as far as it got; it falls
 *  short (up); out.
 *  Life: as lost, then a heart beats in the floor, which is yours again; out.
 *  Crown (the run won): the boss, close; it is beaten (hit) and falls off its
 *  tower; its floor is won; the whole tower (far); the crown lands on it; out.
 *  (lit, once the camera has stopped, 300 + 1100 ms and a bit: drawing it is
 *  the heavy moment on a slow phone; won: then the floor fills up, 1 s) */
const STEPS = {
  build: { up: 1500, lit: 2650, out: 3700, end: 3900 },
  climb: { up: 300, lit: 1450, out: 2450, end: 2650 },
  won: { up: null, lit: 500, out: 2200, end: 2400 },
  lost: { up: null, lit: 400, out: 3800, end: 4000 },
  life: { up: null, lit: 400, out: 5300, end: 5500 },
  crown: { up: null, lit: 1650, out: 6700, end: 6900 },
};
/** Crown: the boss is hit, the camera goes back, the crown falls (and, a
 *  moment later, lands: babel-climb-crown, babelTower.scss) */
const HIT_MS = 550;
const FAR_MS = 3000;
const CROWN_MS = 4050;
const CROWN_LANDS_MS = 380;
/** Crown: the crown's top, this far under where the sign starts (rem;
 *  the notch moves it), the tower's foot (of the window's height), and how
 *  tall the crown is, in storeys */
const CROWN_UNDER_SIGN = { phone: 4.75, desktop: 6 };
const CROWN_FOOT = 0.955;
const CROWN_STOREYS = { phone: 0.85, desktop: 1.25 };
/** Build: when a storey hits the ground (babel-climb-land, babelTower.scss),
 *  the first one and each one after it; the shops and the event too */
const LAND_MS = 400;
const LAND_EVERY_MS = 70;
const STOREYS = 13;
/** Lost: the floor, as full as it got, empties */
const SHORT_MS = 1750;
/** Life: a heart beats in the floor (babel-climb-heart, babelTower.scss),
 *  then the floor is yours again */
const HEART_MS = 2700;
const SAVED_MS = 4100;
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
type Step = "hold" | "up" | "hit" | "lit" | "far" | "crown" | "short" | "heart" | "saved" | "out";
interface Show {
  kind: Kind;
  /** The floor just passed */
  floor: number;
  /** Climb: up to the shop / the event over it, or from there on */
  stop?: "to" | "from";
  /** Lost: the floor's points and the ones it asked for */
  points?: number;
  goal?: number;
  /** Life: the ones left */
  lives?: number;
}

/** A floor that fell short of its goal */
const short = (kind: "lost" | "life", { floor, results, lives }: BabelRunState): Show | null => {
  const last = results[results.length - 1];
  const points = last ? goalPoints(last) : 0;
  const goal = last?.goal ?? 0;
  return points < goal ? { kind, floor, points, goal, lives } : null;
};

const BUILD: Show = { kind: "build", floor: 1 };

/** Little tiles that fly out of a place just won */
function Burst({ className = "" }: { className?: string }) {
  return (
    <span className={`babel-climb__burst ${className}`} aria-hidden="true">
      {Array.from({ length: BURST }, (_, i) => (
        <i key={i} style={{ "--a": `${(360 / BURST) * i + (i % 2) * 9}deg` } as CSSProperties} />
      ))}
    </span>
  );
}

/**
 * The tower, over the whole screen. When a run starts, over its welcome,
 * `build`: it goes up storey by storey and the camera comes down to floor 1.
 * Then, twice for each floor:
 * - `won`, from the board to the floor's points: the floor just played, close,
 *   turns yellow.
 * - `climb`, each time you go up: to the shop or the event over that floor
 *   (they open once it is over), or to the next floor (the antesala). The
 *   camera follows and the place you get to lights up.
 * And, from the board to the end (both asked for by the user): `lost`, when
 * the tower wins, the floor fills up as far as its goal was reached, and goes
 * out (with an extra life, `life`: then a heart beats in it and the floor is
 * yours to play again); `crown`, when you do: the boss falls, its floor is won and the
 * tower gets its crown, the one it wears on the screen under it.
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
        play(short("lost", s));
      } else if (sameRun && prev.phase === "floor" && s.phase === "life") {
        play(short("life", s));
      } else if (sameRun && prev.phase === "floor" && s.phase === "finished" && s.won)
        play({ kind: "crown", floor: BOSS_FLOOR });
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
    // The crown's fanfare: once, with it or as soon as this is skipped (the
    // screen under it leaves it to us)
    let fanfare = kind === "crown";
    const crownFanfare = () => {
      if (!fanfare) return;
      fanfare = false;
      noteWin();
      sfx("win");
    };
    const timers = [
      setTimeout(() => setStep("lit"), at.lit),
      setTimeout(() => {
        setStep("out");
        cover(false);
      }, at.out),
      setTimeout(() => play(null), at.end),
    ];
    if (kind === "lost" || kind === "life") timers.push(setTimeout(() => setStep("short"), SHORT_MS));
    if (kind === "life")
      timers.push(
        setTimeout(() => setStep("heart"), HEART_MS),
        setTimeout(() => setStep("saved"), SAVED_MS),
      );
    if (kind === "crown")
      timers.push(
        setTimeout(() => setStep("hit"), HIT_MS),
        setTimeout(() => setStep("far"), FAR_MS),
        setTimeout(() => setStep("crown"), CROWN_MS),
        setTimeout(crownFanfare, CROWN_MS + CROWN_LANDS_MS),
      );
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
        : kind === "crown"
          ? // (two blows, the boss down, its floor, the way back, the crown)
            sfxAt(
              [HIT_MS, "bossHit", { volume: 0.6 }],
              [HIT_MS + 220, "bossHit", { volume: 0.7, rate: 0.85 }],
              [HIT_MS + 440, "bossDown", { volume: 0.6 }],
              [at.lit, "floorWon", { volume: 0.6 }],
              [FAR_MS, "climb", { volume: 0.4, rate: 0.8 }],
              [CROWN_MS + CROWN_LANDS_MS, "storey", { volume: 0.5, rate: 0.8 }],
            )
        : kind === "lost"
          ? // (the end's own sound is under it)
            () => {}
        : kind === "life"
          ? sfxAt(
              [HEART_MS, "storey", { volume: 0.5, rate: 1.2 }],
              [HEART_MS + 600, "storey", { volume: 0.5, rate: 1.2 }],
              [SAVED_MS, "arrive", { volume: 0.5 }],
            )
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
      if (kind !== "build" && kind !== "climb" && Date.now() - startedAt < WON_KEYS_MS) return;
      play(null);
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      timers.forEach(clearTimeout);
      quiet();
      crownFanfare();
      window.removeEventListener("keydown", onKey, true);
    };
  }, [show, hold, play]);

  useEffect(() => preloadSfx("storey", "floorWon", "arrive", "climb", "bossHit", "bossDown", "win"), []);

  // From how far the whole tower fits. Build: its foot near the bottom. Crown:
  // from its foot, on the ground, to the crown, right under the sign: with
  // more air around it the crown was tiny (asked for by the user, who also
  // tried only its upper half: the whole tower and the ground have to be seen)
  const cameraRef = useRef<HTMLDivElement>(null);
  const signRef = useRef<HTMLSpanElement>(null);
  const isMobile = useMobileLayout();
  const building = show?.kind === "build";
  const crowning = show?.kind === "crown";
  useLayoutEffect(() => {
    const camera = cameraRef.current;
    if (!camera || !(building || crowning)) return;
    const tower = camera.querySelector<HTMLElement>(".babel-spire");
    if (!tower) return;
    const height = tower.offsetHeight;
    const screen = window.innerHeight;
    const storey = (tower.lastElementChild as HTMLElement).offsetHeight;
    if (crowning) {
      const on = isMobile ? "phone" : "desktop";
      const foot = screen * CROWN_FOOT;
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      const top = (signRef.current?.offsetTop ?? 0) + CROWN_UNDER_SIGN[on] * rem;
      const scale = (foot - top) / (height + storey * CROWN_STOREYS[on]);
      const y = foot - screen * 0.58 - scale * (height - storey / 2);
      camera.style.setProperty("--far", `translateY(${y}px) scale(${scale})`);
      return;
    }
    const scale = Math.min(1, (screen * 0.8) / height);
    // (the middle of floor 1 is on the line at 58 %: this is how far the foot
    // is under it)
    const foot = (scale * storey) / 2;
    const y = screen * (0.92 - 0.58) - foot;
    camera.style.setProperty("--far", `translateY(${y}px) scale(${scale})`);
  }, [building, crowning, isMobile]);

  if (!show) return null;
  const { floor, stop } = show;
  const perfect = useBabelStore
    .getState()
    .results.some((r) => r.floor === floor && r.perfect && r.passed !== false && !r.bonus);
  // (the crown starts as any floor won: the boss's)
  const won = show.kind === "won" || crowning;
  const life = show.kind === "life";
  const saved = life && (step === "saved" || step === "out");
  const lost = show.kind === "lost" || life;
  const { points = 0, goal = 1 } = show;
  // (however close it was, it's seen that it didn't get there)
  const share = Math.min(0.92, Math.max(0, points / goal));
  const fell = lost && !saved && (step === "short" || step === "heart" || step === "out");
  const next = floor + 1;
  const lit = step === "lit" || step === "far" || step === "crown" || step === "out";
  const crowned = crowning && (step === "crown" || step === "out");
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
      className={`babel-climb is-${step} ${won ? "is-won" : ""} ${crowning ? `is-crowning ${lit ? "is-lit" : ""}` : ""} ${crowned ? "is-crowned" : ""} ${building ? "is-build" : ""} ${lost ? "is-lost" : ""} ${fell ? "is-fell" : ""} ${saved ? "is-saved" : ""} ${share > 0.5 ? "is-over" : ""}`}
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
            crowned={crowned}
            heart={step === "heart"}
            className="babel-climb__tower"
          />
          {crowned && <Burst className="is-crown" />}
        </div>
        {won && lit && <Burst />}
        {saved && <Burst className="is-life" />}
      </div>
      <span className="babel-climb__sign" ref={signRef}>
        {fell && (
          <>
            <strong className="screen-ribbon screen-ribbon--pink">{t("common.missing", { n: goal - points })}</strong>
            <span className="babel-climb__short">
              {t(floor >= BOSS_FLOOR ? "babel.summary.failedBoss" : "babel.summary.failed", { floor, points, goal })}
            </span>
          </>
        )}
        {saved && (
          <>
            <strong key="saved" className="screen-ribbon screen-ribbon--green">
              {t("babel.life.again", { floor })}
            </strong>
            <span className="babel-climb__short">{t("babel.life.left", { count: show.lives ?? 0 })}</span>
          </>
        )}
        {crowned && (
          <strong key="crown" className="screen-ribbon screen-ribbon--green">
            {t("babel.summary.won")}
          </strong>
        )}
        {!lost && !crowned && (lit || (!won && !building && stop !== "from")) && (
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
