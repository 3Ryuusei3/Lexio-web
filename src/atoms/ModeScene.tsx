import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import type { GameModeId } from "../modes/types";
import { FLOORS } from "../modes/babel/floors";
import { CREAM, CYAN, DIM, INK, Moving, Tile, YELLOW, round } from "./ModeScenePieces";
import SceneAround, { Alive } from "./ModeSceneWide";

/** Where INFINITO's five tiles go, by how many levels are behind (0–2) */
const PATHS = [
  [[60, 84], [134, 104], [204, 72], [270, 100], [330, 70]],
  [[34, 108], [112, 80], [194, 98], [262, 68], [326, 94]],
  [[28, 112], [92, 84], [170, 76], [250, 96], [316, 64]],
];

/** INFINITO: the way from level to level, the one to play in front */
function Levels({ level, wide }: { level: number; wide: boolean }) {
  const behind = Math.min(2, Math.max(0, level - 1));
  const path = PATHS[behind];
  const [x, y] = path[behind];
  // (25 dashes before the way: a mode's menu is wider than its tile. There,
  // the dots run)
  const way = (
    <path
      {...round}
      className={wide ? "scene-loop scene-loop--march" : undefined}
      d={`M-485 100H-160${path.map((p) => ` L${p[0]} ${p[1]}`).join("")} L520 90H850`}
      fill="none"
      stroke={INK}
      strokeWidth="5"
      strokeDasharray="1 12"
    />
  );
  return (
    <>
      {way}
      {path.map((p, i) =>
        i === behind ? null : (
          // (the others follow it, a smaller jump, the nearest first)
          <Moving key={i} x={p[0]} y={p[1]} move="skip" after={0.08 + Math.abs(i - behind) * 0.09}>
            <Tile
              size={44}
              text={level - behind + i}
              rotate={i % 2 ? 5 : -4}
              fill={i < behind ? INK : DIM}
              ink={i < behind ? "var(--mode)" : INK}
            />
          </Moving>
        ),
      )}
      <Moving x={x} y={y - 4} move="hop">
        <Tile size={74} text={level} rotate={-5} />
      </Moving>
    </>
  );
}

const FLOOR_H = 11.6;
const TOWER_X = 176;

/** BABEL: the tower, dark up to the floor to play (light), the boss's crown */
function Tower({ floor, thumb, wide }: { floor: number; thumb: boolean; wide: boolean }) {
  const { t } = useTranslation();
  const width = (n: number) => 118 - n * 6.2;
  const x = TOWER_X + width(floor) / 2 + 6;
  const y = Math.min(133, 154 - floor * FLOOR_H + 6);
  return (
    <>
      {!wide && (
        <path
          d="M22 58a14 14 0 0 1 26-6 11 11 0 0 1 20 6 9 9 0 0 1 0 17H26a9 9 0 0 1-4-17zM278 92a14 14 0 0 1 26-6 11 11 0 0 1 20 6 9 9 0 0 1 0 17h-42a9 9 0 0 1-4-17z"
          fill="#ffc88f"
        />
      )}
      {Array.from({ length: FLOORS }, (_, i) => i + 1).map((n) => (
        // (a small wave up the floors, and the crown jumps at the end)
        <Moving key={n} x={TOWER_X} y={154 - n * FLOOR_H} move="sway" after={(n - 1) * 0.045}>
          <rect
            x={-width(n) / 2}
            width={width(n)}
            height={FLOOR_H}
            rx="3"
            fill={n < floor ? INK : n === floor ? CREAM : DIM}
            stroke={INK}
            strokeWidth="2.6"
          />
        </Moving>
      ))}
      <Moving x={TOWER_X} y={38} move="skip" after={0.4}>
        <path
          {...round}
          d="M-20 0-22-23l11 9L0-30l11 16 11-9-2 23z"
          fill={YELLOW}
          stroke={INK}
          strokeWidth="3"
        />
      </Moving>
      {!thumb && (
        <g transform={`translate(${x} ${y})`}>
          <path
            {...round}
            d="M0 0l13-13h48a5 5 0 0 1 5 5V8a5 5 0 0 1-5 5H13z"
            fill={CREAM}
            stroke={INK}
            strokeWidth="3"
          />
          <text x="37" y="6.5" textAnchor="middle" fontSize="17" fill={INK}>
            {t("home.floorShort", { floor })}
          </text>
        </g>
      )}
    </>
  );
}

/** SPRINT: the stopwatch (also its icon), and a word being found */
function Stopwatch({ thumb, wide }: { thumb: boolean; wide: boolean }) {
  const ring = <path {...round} d="M0-50a50 50 0 1 1-47.5 34.4" fill="none" stroke={DIM} strokeWidth="9" />;
  return (
    <>
      {!thumb && !wide && <path {...round} d="M18 62h42M6 98h46" stroke={INK} strokeWidth="7" />}
      <rect x="116" y="8" width="24" height="16" rx="5" fill={INK} />
      <path {...round} d="M172 29l7 7" stroke={INK} strokeWidth="12" />
      <circle cx="128" cy="88" r="58" fill={INK} />
      <circle cx="128" cy="82" r="58" fill={CREAM} stroke={INK} strokeWidth="4" />
      {wide ? (
        <Alive x={128} y={82} loop="spin" every={3.6}>
          {ring}
        </Alive>
      ) : (
        <Moving x={128} y={82} move="turn">
          {ring}
        </Moving>
      )}
      <text x="128" y="94" textAnchor="middle" fontSize="35" fill={INK}>
        2:30
      </text>
      {!thumb &&
        [4, 5].map((length, row) =>
          Array.from({ length }, (_, i) => {
            const slot = (fill: string) => (
              <rect x="-10.5" y="-12.5" width="21" height="25" rx="6" fill={fill} stroke={INK} strokeWidth="2.8" />
            );
            return (
              <g key={`${row}-${i}`} transform={`translate(${228.5 + i * 25} ${64.5 + row * 34})`}>
                {slot(row || wide ? DIM : CREAM)}
                {/* (the letters go in, one after another, and again) */}
                {wide && (
                  <Alive loop="fill" every={4.4} style={{ animationDelay: `${0.4 + (row * 4 + i) * 0.22 + row * 0.2}s` }}>
                    {slot(CREAM)}
                  </Alive>
                )}
              </g>
            );
          }),
        )}
    </>
  );
}

/** x, y, turn, colour of the four letters around the page */
const DAILY_TILES: [number, number, number, string][] = [
  [44, 60, -12, CREAM],
  [82, 112, 8, YELLOW],
  [262, 50, 9, "var(--clr-lose)"],
  [304, 104, -8, CREAM],
];

/** RETO DIARIO: today's calendar page (it changes at 0:00 UTC, like the
 *  challenge), ticked once played */
function CalendarPage({ done, thumb, wide }: { done: boolean; thumb: boolean; wide: boolean }) {
  const { t, i18n } = useTranslation();
  const now = new Date();
  const month = new Intl.DateTimeFormat(i18n.language, { month: "short", timeZone: "UTC" })
    .format(now)
    .replace(".", "")
    .slice(0, 3)
    .toUpperCase();
  return (
    <>
      {!thumb &&
        DAILY_TILES.map(([x, y, turn, fill], i) => {
          const tile = <Tile size={42} text={t("home.dailyTiles")[i]} rotate={turn} fill={fill} />;
          return wide ? (
            <Alive key={x} x={x} y={y} loop="bob" every={2.6} from={i * 0.65}>
              {tile}
            </Alive>
          ) : (
            <g key={x} transform={`translate(${x} ${y})`}>
              {tile}
            </g>
          );
        })}
      <Moving x={172} y={82} move="tilt">
        <g transform="rotate(-3) translate(-172 -82)">
          <rect x="118" y="22" width="108" height="124" rx="16" fill={INK} />
          <rect x="118" y="15" width="108" height="124" rx="16" fill={CREAM} stroke={INK} strokeWidth="4" />
          <path d="M120 31a14 14 0 0 1 14-14h76a14 14 0 0 1 14 14v16H120z" fill={INK} />
          <text x="172" y="39" textAnchor="middle" fontSize="19" fill="var(--mode)">
            {month}
          </text>
          <text x="172" y="115" textAnchor="middle" fontSize="64" fill={INK}>
            {now.getUTCDate()}
          </text>
        </g>
        {done && (
          <g transform="translate(50 42) rotate(8)">
            <circle r="23" fill="var(--mode)" stroke={INK} strokeWidth="4" />
            <path {...round} d="M-10 1l7 8 13-16" fill="none" stroke={INK} strokeWidth="6" />
          </g>
        )}
      </Moving>
    </>
  );
}

/** x, y, colour, turn */
const CONFETTI: [number, number, string, number][] = [
  [26, 30, YELLOW, 20],
  [62, 62, CREAM, -30],
  [40, 104, CYAN, 50],
  [84, 24, CYAN, -10],
  [268, 26, YELLOW, -24],
  [306, 56, CYAN, 30],
  [322, 108, CREAM, 12],
  [288, 92, YELLOW, 60],
  [20, 140, CREAM, -8],
];
/** x, y, screen, turn, its letter */
const PHONES: [number, number, string, number, string][] = [
  [108, 121, "var(--clr-still)", -9, "L"],
  [170, 126, CYAN, 0, "E"],
  [232, 121, YELLOW, 9, "X"],
];

/** FIESTA: the TV, the players' phones and confetti */
function Party({ thumb, wide }: { thumb: boolean; wide: boolean }) {
  return (
    <>
      {(thumb || wide ? [] : CONFETTI).map(([x, y, fill, turn]) => (
        <rect
          key={`${x}-${y}`}
          x={x - 7}
          y={y - 4}
          width="15"
          height="9"
          rx="3"
          fill={fill}
          stroke={INK}
          strokeWidth="2.4"
          transform={`rotate(${turn} ${x} ${y})`}
        />
      ))}
      <path {...round} d="M150 22 134 4M190 22l16-18" stroke={INK} strokeWidth="6" />
      <rect x="98" y="24" width="144" height="98" rx="18" fill={INK} />
      <rect x="110" y="34" width="120" height="76" rx="11" fill={CREAM} />
      <g transform="translate(170 64)">
        <g className={wide ? "scene-loop scene-loop--beat" : undefined} style={wide ? { animationDuration: "0.66s" } : undefined}>
          <path
            {...round}
            d="M0-27l8.5 18L28-6.5 13.5 7l4 19.5L0 17l-17.5 9.5L-13.5 7-28-6.5-8.5-9z"
            fill={YELLOW}
            stroke={INK}
            strokeWidth="4"
            transform="scale(0.74)"
          />
        </g>
      </g>
      {PHONES.map(([x, y, fill, turn, letter], i) => (
        <Moving key={letter} x={x} y={y} move="hop" after={i * 0.12}>
          <g transform={`rotate(${turn})`}>
            <rect x="-19" y="-29" width="38" height="64" rx="9" fill={INK} />
            <rect x="-19" y="-32" width="38" height="64" rx="9" fill={INK} stroke={INK} strokeWidth="3" />
            <rect x="-15" y="-25" width="30" height="47" rx="5" fill={fill} />
            <path {...round} d="M-4-28.5h8" stroke={CREAM} strokeWidth="2.5" />
            <circle cy="27.5" r="2.5" fill={CREAM} />
            <Tile y={-1} size={21} text={letter} />
          </g>
        </Moving>
      ))}
    </>
  );
}

/** What each mode's thumbnail shows of its drawing: its main piece, centred
 *  and with room around it (BABEL's stands on the bottom edge) */
const THUMB_VIEW: Partial<Record<GameModeId, string>> = {
  babel: "81 -33 190 188",
  sprint: "36 -16 184 188",
  daily: "82 -14 180 190",
  fiesta: "64 -16 212 190",
};
const levelView = (level: number) => {
  const behind = Math.min(2, Math.max(0, level - 1));
  const [x, y] = PATHS[behind][behind];
  return `${x - 62} ${y - 70} 124 132`;
};

/**
 * A mode's drawing on the home, on its colour, saying where the player is:
 * INFINITO's level, BABEL's floor, today's challenge done. `thumb`: just its
 * main piece (phones' rows). `wide`: its background filling the strip,
 * always moving (a mode's menu).
 */
export default function ModeScene({
  mode,
  at = 1,
  done = false,
  thumb = false,
  wide = false,
}: {
  mode: GameModeId;
  /** Its saved game's level or floor */
  at?: number;
  /** Today's challenge already played */
  done?: boolean;
  thumb?: boolean;
  wide?: boolean;
}) {
  const drawing: Partial<Record<GameModeId, () => ReactNode>> = {
    arcade: () => <Levels level={at} wide={wide} />,
    // (CLÁSICO: only in its own menu)
    infinite: () => <Levels level={at} wide={wide} />,
    babel: () => <Tower floor={at} thumb={thumb} wide={wide} />,
    sprint: () => <Stopwatch thumb={thumb} wide={wide} />,
    daily: () => <CalendarPage done={done} thumb={thumb} wide={wide} />,
    fiesta: () => <Party thumb={thumb} wide={wide} />,
  };
  const view = thumb ? (mode === "arcade" ? levelView(at) : THUMB_VIEW[mode]) : "-25 0 394 152";
  return (
    <span className={`mode-scene ${thumb ? "mode-scene--thumb" : ""} ${wide ? "mode-scene--wide" : ""}`} aria-hidden="true">
      <svg viewBox={view} preserveAspectRatio={thumb && mode === "babel" ? "xMidYMax" : undefined}>
        {wide && <SceneAround mode={mode} />}
        {drawing[mode]?.()}
      </svg>
    </span>
  );
}
