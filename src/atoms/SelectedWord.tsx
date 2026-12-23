import { useLayoutEffect, useMemo, useRef } from "react";
import { getLanguageConstants } from "../constant";
import HiddenLetterIcon from "./HiddenLetterIcon";

import ShuffledWordObjectType, { type TileSpecial } from "../types/ShuffledWordObject";
import Mechanics from "../types/Mechanics";
import { usePlayLanguage } from "../i18n/playLanguage";

interface SelectedWordProps {
  shuffledWordObject: ShuffledWordObjectType[];
  percentage: number;
  gameMechanics: Mechanics;
  SHOW_LETTERS_PERCENTAGE: number;
  /** BABEL Vocales de oro: the vowels' tiles in gold */
  goldVowels?: boolean;
  /** SPRINT: the golden letter (its words are worth twice), marked ×2 */
  goldLetter?: string | null;
  /** BABEL Estático: the letters never move, every tile tangled */
  tangled?: boolean;
  /** BABEL, an elite's blackout: the places (0, 1…) of the tiles that are
   *  dark now (the boss's darkens them all: the board's class) */
  darkTiles?: number[] | null;
  /** BABEL, El Ladrón: places taken off the board for now (their letters
   *  still count) */
  stolenTiles?: number[] | null;
  /** When the clock starts (local ms): the letters have dropped in by then */
  startsAt?: number;
}

/** BABEL special tiles: the mark on the tile's corner */
const TILE_MARK: Record<TileSpecial, string> = { x2: "×2", coin: "$", time: "+2s" };

/** Wind streaks (each one curls at its end), in a 200×60 box */
const GUST_PATHS = [
  "M4 8 C50 3 100 14 150 8 S186 2 188 9 S180 16 176 12",
  "M24 22 C72 17 122 28 170 21 S197 15 197 22 S189 29 185 25",
  "M0 36 C46 31 96 42 140 35 S174 29 176 36 S170 43 166 39",
  "M30 50 C76 45 124 56 164 49 S192 43 193 50 S186 57 182 53",
];

// The round's intro: each tile drops in, one after another
const INTRO_DROP_MS = 520;
const INTRO_DELAY_MS = 120;
const INTRO_STAGGER_MS = 85;
/** With less time than this share of it, no drop at all */
const MIN_INTRO_PACE = 0.25;
const introMs = (tiles: number) =>
  INTRO_DELAY_MS + Math.max(0, tiles - 1) * INTRO_STAGGER_MS + INTRO_DROP_MS;

/**
 * A gust of wind across the letters: three streaks blowing left to right,
 * drawn on top of the board for a moment, then removed
 */
function windGust(host: HTMLElement | null) {
  if (!host) return;
  host.querySelector(":scope > .wind-gust")?.remove();
  // Over the tiles only (the board row can be much wider)
  const tiles = host.querySelectorAll<HTMLElement>(":scope > .selectedLetter");
  if (!tiles.length) return;
  const first = tiles[0];
  const last = tiles[tiles.length - 1];
  const left = Math.min(first.offsetLeft, last.offsetLeft);
  const right = Math.max(first.offsetLeft, last.offsetLeft) + last.offsetWidth;
  const gust = document.createElement("span");
  gust.className = "wind-gust";
  // (a little past both ends)
  const pad = first.offsetWidth * 0.4;
  gust.style.left = `${left - pad}px`;
  gust.style.width = `${right - left + 2 * pad}px`;
  gust.setAttribute("aria-hidden", "true");
  // Each streak twice: an ink outline under the cream line (cartoon style,
  // readable over the cream tiles and the purple board)
  gust.innerHTML = `<svg viewBox="0 0 200 60" preserveAspectRatio="none">${GUST_PATHS.map(
    (d, i) =>
      ["ink", "line"]
        .map(
          (c) =>
            `<path class="wind-gust__${c}" d="${d}" pathLength="100" style="animation-delay:${i * 70}ms" />`,
        )
        .join(""),
  ).join("")}</svg>`;
  host.appendChild(gust);
  window.setTimeout(() => gust.remove(), 1000);
}

export default function SelectedWord({
  shuffledWordObject,
  percentage,
  gameMechanics,
  SHOW_LETTERS_PERCENTAGE,
  goldVowels = false,
  goldLetter = null,
  tangled = false,
  darkTiles = null,
  stolenTiles = null,
  startsAt,
}: SelectedWordProps) {
  const playLanguage = usePlayLanguage();
  const { POINTS_PER_LETTER } = getLanguageConstants(playLanguage);
  // RELÁMPAGO's letter: every tile with it flickers before a strike
  const lightningLetter = gameMechanics.lightning
    ? (shuffledWordObject.find((l) => l.isLightning)?.letter ?? null)
    : null;

  const getLetterClasses = (letter: ShuffledWordObjectType) => {
    const classes = ["selectedLetter"];

    if (letter.isDark && gameMechanics.dark) {
      if (percentage < SHOW_LETTERS_PERCENTAGE) {
        classes.push("dark-outline");
      } else {
        classes.push("dark");
      }
    }

    if (letter.isFake && percentage < SHOW_LETTERS_PERCENTAGE) {
      classes.push("fake");
    }

    if (letter.isHidden && gameMechanics.hidden) {
      classes.push("hidden");
    }

    // RELÁMPAGO's tile (until the letters show), unless the dark letter
    // covers it right now: then it is just the dark one
    const isLightning =
      !!letter.isLightning &&
      !!gameMechanics.lightning &&
      percentage > SHOW_LETTERS_PERCENTAGE &&
      !(letter.isDark && gameMechanics.dark);

    if (
      letter.isCommon &&
      !isLightning &&
      (!letter.isDark || percentage < SHOW_LETTERS_PERCENTAGE)
    ) {
      classes.push("common");
    }

    if ((letter.isStill && gameMechanics.still) || (tangled && !letter.isFake)) {
      classes.push("still");
    }

    if (goldVowels && "aeiouáéíóú".includes(letter.letter) && !letter.isFake) {
      classes.push("gold-vowel");
    }

    if (goldLetter && letter.letter === goldLetter) classes.push("gold-letter");

    // RELÁMPAGO: yellow, a bolt behind the letter and sparks around it
    // (over the other colours; mirrored, it still turns round)
    if (isLightning) {
      classes.push("lightning");
    }
    // (its twins on the board: they flicker with it, nothing else)
    if (
      lightningLetter &&
      !letter.isLightning &&
      !letter.isFake &&
      letter.letter === lightningLetter &&
      percentage > SHOW_LETTERS_PERCENTAGE
    ) {
      classes.push("lightning-twin");
    }

    // INFINITO arcade: the X tile (its words charge the LEXIO bar)
    if (letter.isLexioX && !(letter.isDark && gameMechanics.dark)) {
      classes.push("lexio-x");
    }

    // BABEL special tile (×2, $, +2 s)
    if (letter.special) {
      classes.push("special", `special--${letter.special}`);
    }

    // Dark and hidden letters are never mirrored (they already hide the
    // letter)
    const isDark = letter.isDark && gameMechanics.dark;
    const isHidden = letter.isHidden && gameMechanics.hidden;
    if (
      letter.isMirrored &&
      gameMechanics.mirrored &&
      // Dark and hidden letters are never shown mirrored
      !(letter.isDark && gameMechanics.dark) &&
      !(letter.isHidden && gameMechanics.hidden) &&
      !isDark &&
      !isHidden &&
      percentage > SHOW_LETTERS_PERCENTAGE
    ) {
      classes.push("mirrored");
    }

    return classes.join(" ");
  };

  const getDisplayLetter = (letter: ShuffledWordObjectType) => {
    if (
      letter.isHidden &&
      gameMechanics.hidden &&
      percentage > SHOW_LETTERS_PERCENTAGE
    ) {
      return <HiddenLetterIcon />;
    }
    return letter.letter;
  };

  // Stable identity per tile (letter + its occurrence; the fake one apart),
  // so a shuffle moves the same tiles instead of rebuilding them
  const tiles = useMemo(() => {
    const seen: Record<string, number> = {};
    return shuffledWordObject.map((letter) => {
      const base = `${letter.isFake ? "fake:" : ""}${letter.letter}`;
      seen[base] = (seen[base] ?? 0) + 1;
      return { letter, key: `${base}#${seen[base]}` };
    });
  }, [shuffledWordObject]);

  // Shuffle animation (FLIP): each tile starts where it was and hops to its
  // new place. Uses offsetLeft (layout position: ignores the tilt and the
  // flip animations) and the `translate` / `scale` properties (free from
  // `transform`, which the flip animations use).
  const tileRefs = useRef(new Map<string, HTMLSpanElement>());
  const lastLeft = useRef(new Map<string, number>());
  const boardRef = useRef<HTMLDivElement>(null);
  // When the tiles first showed (the intro drop-in comes first)
  const shownAt = useRef(Infinity);
  if (shownAt.current === Infinity && shuffledWordObject.length > 0) {
    shownAt.current = performance.now();
  }
  useLayoutEffect(() => {
    const now = new Map<string, number>();
    tileRefs.current.forEach((el, key) => now.set(key, el.offsetLeft));
    // While the tiles are still dropping in (the round's first shuffle comes
    // a moment after they show), no hop: it replaced the drop and tiles
    // jumped about after landing. They just take their new places
    if (performance.now() - shownAt.current < introMs(now.size)) {
      lastLeft.current = now;
      return;
    }
    let order = 0;
    now.forEach((left, key) => {
      const before = lastLeft.current.get(key);
      const el = tileRefs.current.get(key);
      if (before === undefined || !el) return;
      const dx = before - left;
      if (Math.abs(dx) < 1) return;
      // Each tile hops along an arc (higher the further it goes), a moment
      // after the previous one, and lands with a small squash
      const lift = -Math.min(1.6, 0.6 + Math.abs(dx) / el.offsetWidth / 3);
      el.animate?.(
        [
          { translate: `${dx}px 0`, scale: "1" },
          {
            translate: `${dx / 2}px ${lift * el.offsetHeight * 0.35}px`,
            scale: "1.08",
            offset: 0.45,
          },
          { translate: "0 0", scale: "1.04 0.94", offset: 0.85 },
          { translate: "0 0", scale: "1" },
        ],
        {
          duration: 520,
          delay: order * 35,
          easing: "cubic-bezier(0.33, 0, 0.25, 1)",
          fill: "backwards",
        },
      );
      order += 1;
    });
    lastLeft.current = now;
    // Tiles moved: a gust of wind blows across the board (every shuffle:
    // the level's, Remolino's, the whirl boss's). Not while the tiles are
    // still dropping in
    if (order > 0 && performance.now() - shownAt.current > 1600) {
      windGust(boardRef.current);
    }
  }, [tiles]);

  // The round's intro (before the clock runs): the tiles drop into place
  // one after another, the first time the board shows. Shown late (a room's
  // round already on its way) they drop faster, or are just there: never
  // still falling with the clock running
  const introDone = useRef(false);
  useLayoutEffect(() => {
    if (introDone.current || tiles.length === 0) return;
    introDone.current = true;
    const pace = startsAt === undefined ? 1 : Math.min(1, (startsAt - Date.now()) / introMs(tiles.length));
    if (pace < MIN_INTRO_PACE) return;
    let i = 0;
    tileRefs.current.forEach((el) => {
      el.animate?.(
        [
          { translate: "0 -160%", scale: "0.6", opacity: 0 },
          { translate: "0 12%", scale: "1.06 0.92", opacity: 1, offset: 0.7 },
          { translate: "0 0", scale: "1", opacity: 1 },
        ],
        {
          duration: INTRO_DROP_MS * pace,
          delay: (INTRO_DELAY_MS + i * INTRO_STAGGER_MS) * pace,
          easing: "cubic-bezier(0.3, 0, 0.3, 1)",
          fill: "backwards",
        },
      );
      i += 1;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tiles]);

  return (
    <div
      ref={boardRef}
      className="selectedWord"
      style={{ "--count": shuffledWordObject.length } as React.CSSProperties}
    >
      {tiles.map(({ letter, key }, place) => (
        <span
          key={key}
          ref={(el) => {
            if (el) tileRefs.current.set(key, el);
            else tileRefs.current.delete(key);
          }}
          className={`${getLetterClasses(letter)}${darkTiles?.includes(place) ? " is-blacked" : ""}${stolenTiles?.includes(place) ? " is-stolen" : ""}`}
        >
          {getDisplayLetter(letter)}
          {goldLetter && letter.letter === goldLetter && (
            <span className="tileSpecial" aria-hidden="true">
              ×2
            </span>
          )}
          {letter.special && (
            <span className="tileSpecial" aria-hidden="true">
              {TILE_MARK[letter.special]}
            </span>
          )}
          <span className="letterPoints">
            {POINTS_PER_LETTER[
              letter.letter as keyof typeof POINTS_PER_LETTER
            ] || 1}
          </span>
        </span>
      ))}
    </div>
  );
}
