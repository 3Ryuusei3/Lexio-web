/**
 * Pieces for the "cómo se juega" pictures: the game's own tiles, board
 * words, chips and buttons, sized to fit the onboarding's stage.
 */
import type { CSSProperties, ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { getLanguageConstants } from "../../constant";
import HiddenLetterIcon from "../HiddenLetterIcon";

type Size = "" | "sm" | "lg";
const BASE_M: Record<Size, number> = { "": 50, sm: 40, lg: 62 };
const BASE_D: Record<Size, number> = { "": 64, sm: 52, lg: 80 };

/**
 * A word as letter tiles. Their size fits the row in the stage (phones:
 * 300px, desktop: 520px), so long words never overflow.
 * cls: classes by index (fake, hidden, still…); "?" shows a hole.
 */
export function Tiles({
  word,
  cls = {},
  size = "",
  points = true,
  tilt = true,
  maxw = 300,
  maxd = 520,
}: {
  word: string;
  cls?: Record<number, string>;
  size?: Size;
  points?: boolean;
  tilt?: boolean;
  maxw?: number;
  maxd?: number;
}) {
  const { i18n } = useTranslation();
  const { POINTS_PER_LETTER } = getLanguageConstants(i18n.language);
  const n = Math.max(1, word.length);
  const style = {
    "--tm": `${Math.min(BASE_M[size], Math.floor((maxw - (n - 1) * 6) / n))}px`,
    "--td": `${Math.min(BASE_D[size], Math.floor((maxd - (n - 1) * 8) / n))}px`,
  } as CSSProperties;
  return (
    <div className={`selectedWord ${tilt ? "ob-tilt" : ""}`} style={style}>
      {word.split("").map((l, i) => {
        const c = cls[i] ?? "";
        return (
          <span key={i} className={`selectedLetter ${c}`}>
            {c.includes("hidden") ? <HiddenLetterIcon /> : l.toUpperCase()}
            {c.includes("gold-letter") && <span className="tileSpecial">×2</span>}
            {points && (
              <span className="letterPoints">
                {(POINTS_PER_LETTER as Record<string, number>)[l] ?? 1}
              </span>
            )}
          </span>
        );
      })}
    </div>
  );
}

/** Points of a word with the language's letter values */
export function useWordPoints() {
  const { i18n } = useTranslation();
  const { POINTS_PER_LETTER } = getLanguageConstants(i18n.language);
  return (w: string) =>
    w
      .toLowerCase()
      .split("")
      .reduce((s, l) => s + ((POINTS_PER_LETTER as Record<string, number>)[l] ?? 1), 0);
}

/** Board words (the first `found` ones found), column by column as on the
 *  board (they come shortest first); those in `golden`
 *  as the game's golden words */
export function MiniWords({
  words,
  found,
  cols = 2,
  hideFrom,
  golden = [],
}: {
  words: string[];
  found: number;
  cols?: number;
  hideFrom?: number;
  golden?: string[];
}) {
  return (
    <ul
      className={`ob-wl ${cols > 1 ? "is-cols" : ""}`}
      style={{ "--c": cols, "--r": Math.ceil(words.length / cols) } as CSSProperties}
    >
      {words.map((w, i) => (
        <li key={w} className={`word ${i < found ? "active" : ""} ${golden.includes(w) ? "word--golden" : ""}`}>
          <span className="wordLetters">
            {w.split("").map((l, j) => (
              <span key={j} className="letter" style={{ "--li": j } as CSSProperties}>
                <span>{hideFrom !== undefined && j >= hideFrom ? "?" : l.toUpperCase()}</span>
              </span>
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
}

export const Chip = ({ kind, children }: { kind?: string; children: ReactNode }) => (
  <span className={`howto-chip ${kind ? `howto-chip--${kind}` : ""}`}>{children}</span>
);

export const Pill = ({ color = "var(--clr-cream)", children }: { color?: string; children: ReactNode }) => (
  <span className="ob-pill" style={{ "--pc": color } as CSSProperties}>
    {children}
  </span>
);

export const Row = ({ children, gap }: { children: ReactNode; gap?: number }) => (
  <div className="ob-row" style={gap !== undefined ? { gap } : undefined}>
    {children}
  </div>
);
export const Col = ({ children, gap }: { children: ReactNode; gap?: number }) => (
  <div className="ob-col" style={gap !== undefined ? { gap } : undefined}>
    {children}
  </div>
);

/** A HUD card: label and number (yellow when the goal is reached) */
export const HudCard = ({
  label,
  value,
  sub,
  yellow,
}: {
  label: string;
  value: string;
  sub?: string;
  yellow?: boolean;
}) => (
  <div className={`ob-card ${yellow ? "is-yellow" : ""}`}>
    <small>{label}</small>
    <b>
      {value}
      {sub && <em>{sub}</em>}
    </b>
  </div>
);

/** The round clock, drawn still (pct: time left) */
export const Clock = ({ secs, pct, color = "var(--clr-win)" }: { secs: number; pct: number; color?: string }) => (
  <div className="ob-timer" style={{ "--p": pct, "--tc": color } as CSSProperties}>
    <span>{secs}</span>
  </div>
);

export const Arrow = () => (
  <svg className="ob-arrow" viewBox="0 0 34 20" aria-hidden="true">
    <path
      d="M3 10h26M22 3l8 7-8 7"
      fill="none"
      stroke="currentColor"
      strokeWidth="4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/** A button as a picture (not clickable); `foot`: TERMINAR and SUBIR, beside
 *  the field, in their curtain red */
export const FakeButton = ({ foot, ghost, children }: { foot?: boolean; ghost?: boolean; children: ReactNode }) => (
  <span className={`btn ob-fake ${ghost ? "ob-fake--ghost" : ""} ${foot ? "ob-fake--foot" : ""}`} aria-hidden="true">
    {children}
  </span>
);

export const PlayerTile = ({ letter, color, rot = -4 }: { letter: string; color: string; rot?: number }) => (
  <span className="player-tile ob-player" style={{ background: color, rotate: `${rot}deg` }}>
    {letter}
  </span>
);

const MEDAL = ["#ffd54a", "#d3d9e8", "#e0915a"];

/** The ranking's podium: gold, silver, bronze, then a few more (you, marked) */
export function Podium({
  top,
  rest,
  you,
}: {
  top: [string, string, string, string][];
  rest: [number, string, string][];
  you: string;
}) {
  // (px on phones; desktop scales them with --pod-u)
  const heights = [92, 72, 58];
  return (
    <div className="ob-pod">
      <div className="ob-pod__top">
        {[1, 0, 2].map((i) => {
          const [l, c, n, v] = top[i];
          return (
            <div key={n} className="ob-pod__c">
              <PlayerTile letter={l} color={c} rot={i === 1 ? 3 : -4} />
              <b>{n}</b>
              <small>{v}</small>
              <span className="ob-pod__b" style={{ "--md": MEDAL[i], height: `calc(var(--pod-u, 1px) * ${heights[i]})` } as CSSProperties}>
                {i + 1}
              </span>
            </div>
          );
        })}
      </div>
      <ol className="ob-pod__l">
        {rest.map(([p, n, v]) => (
          <li key={p} className={n === you ? "is-you" : ""}>
            <i>{p}</i>
            {n}
            <b>{v}</b>
          </li>
        ))}
      </ol>
    </div>
  );
}

export const STROKE = {
  fill: "none",
  stroke: "currentColor",
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

export const HeartIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path fill="currentColor" d="M12 20s-7-4.4-9-9a4.6 4.6 0 0 1 9-2.5A4.6 4.6 0 0 1 21 11c-2 4.6-9 9-9 9z" />
  </svg>
);
