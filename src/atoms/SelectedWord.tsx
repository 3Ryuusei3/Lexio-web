import { useLayoutEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { getLanguageConstants } from "../constant";
import HiddenLetterIcon from "./HiddenLetterIcon";

import ShuffledWordObjectType from "../types/ShuffledWordObject";
import Mechanics from "../types/Mechanics";

interface SelectedWordProps {
  shuffledWordObject: ShuffledWordObjectType[];
  percentage: number;
  gameMechanics: Mechanics;
  SHOW_LETTERS_PERCENTAGE: number;
  /** BABEL Vocales de oro: the vowels' tiles in gold */
  goldVowels?: boolean;
  /** BABEL Estático: the letters never move, every tile tangled */
  tangled?: boolean;
}

export default function SelectedWord({
  shuffledWordObject,
  percentage,
  gameMechanics,
  SHOW_LETTERS_PERCENTAGE,
  goldVowels = false,
  tangled = false,
}: SelectedWordProps) {
  const { i18n } = useTranslation();
  const { POINTS_PER_LETTER } = getLanguageConstants(i18n.language);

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

    if (
      letter.isCommon &&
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
  useLayoutEffect(() => {
    const now = new Map<string, number>();
    tileRefs.current.forEach((el, key) => now.set(key, el.offsetLeft));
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
  }, [tiles]);

  // The round's intro (before the clock runs): the tiles drop into place
  // one after another, the first time the board shows
  const introDone = useRef(false);
  useLayoutEffect(() => {
    if (introDone.current || tiles.length === 0) return;
    introDone.current = true;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let i = 0;
    tileRefs.current.forEach((el) => {
      el.animate?.(
        [
          { translate: "0 -160%", scale: "0.6", opacity: 0 },
          { translate: "0 12%", scale: "1.06 0.92", opacity: 1, offset: 0.7 },
          { translate: "0 0", scale: "1", opacity: 1 },
        ],
        {
          duration: 520,
          delay: 120 + i * 85,
          easing: "cubic-bezier(0.3, 0, 0.3, 1)",
          fill: "backwards",
        },
      );
      i += 1;
    });
  }, [tiles]);

  return (
    <div
      className="selectedWord"
      style={{ "--count": shuffledWordObject.length } as React.CSSProperties}
    >
      {tiles.map(({ letter, key }) => (
        <span
          key={key}
          ref={(el) => {
            if (el) tileRefs.current.set(key, el);
            else tileRefs.current.delete(key);
          }}
          className={getLetterClasses(letter)}
        >
          {getDisplayLetter(letter)}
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
