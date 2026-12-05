import React from "react";
import HiddenLetterIcon from "../atoms/HiddenLetterIcon";
import Mechanics from "../types/Mechanics";

export type MechanicKey = keyof Mechanics;

/** A challenge's example (its texts: mechanicInfo.<key> in the i18n files) */
export interface MechanicInfo {
  key: MechanicKey;
  cssClass: string;
  example: JSX.Element;
}

const MECHANICS_INFO: Record<MechanicKey, Omit<MechanicInfo, "key">> = {
  dark: {
    cssClass: "dark",
    example: (
      <div className="selectedWord">
        <span className="selectedLetter">
          A<span className="letterPoints">1</span>
        </span>
        <span className="selectedLetter">
          B<span className="letterPoints">3</span>
        </span>
        <span className="selectedLetter dark">
          L<span className="letterPoints">1</span>
        </span>
        <span className="selectedLetter">
          A<span className="letterPoints">1</span>
        </span>
      </div>
    ),
  },
  fake: {
    cssClass: "lost",
    example: (
      <div className="selectedWord">
        <span className="selectedLetter">
          A<span className="letterPoints">1</span>
        </span>
        <span className="selectedLetter">
          B<span className="letterPoints">3</span>
        </span>
        <span className="selectedLetter fake">
          S<span className="letterPoints">1</span>
        </span>
        <span className="selectedLetter">
          A<span className="letterPoints">1</span>
        </span>
      </div>
    ),
  },
  hidden: {
    cssClass: "highlight",
    example: (
      <div className="selectedWord">
        <span className="selectedLetter hidden">
          <HiddenLetterIcon />
            <span className="letterPoints">1</span>
        </span>
        <span className="selectedLetter">
          B<span className="letterPoints">3</span>
        </span>
        <span className="selectedLetter">
          L<span className="letterPoints">1</span>
        </span>
        <span className="selectedLetter">
          A<span className="letterPoints">1</span>
        </span>
      </div>
    ),
  },
  still: {
    cssClass: "still",
    example: (
      <div className="selectedWord">
        <span className="selectedLetter">
          A<span className="letterPoints">1</span>
        </span>
        <span className="selectedLetter">
          B<span className="letterPoints">3</span>
        </span>
        <span className="selectedLetter still">
          L<span className="letterPoints">1</span>
        </span>
        <span className="selectedLetter">
          A<span className="letterPoints">1</span>
        </span>
      </div>
    ),
  },
  first: {
    cssClass: "won",
    example: (
      <div
        className="wordlist"
        style={{ "--wordlist-rows": 2, "--wordlist-columns": 2 } as React.CSSProperties}
      >
        <li className="word active">
          <span className="wordLetters">
            <span className="letter">B</span>
            <span className="letter">?</span>
            <span className="letter">?</span>
            <span className="letter">?</span>
          </span>
        </li>
        <li className="word active">
          <span className="wordLetters">
            <span className="letter">A</span>
            <span className="letter">?</span>
            <span className="letter">?</span>
            <span className="letter">?</span>
          </span>
        </li>
        <li className="word active">
          <span className="wordLetters">
            <span className="letter">L</span>
            <span className="letter">?</span>
            <span className="letter">?</span>
            <span className="letter">?</span>
          </span>
        </li>
      </div>
    ),
  },
  lightning: {
    cssClass: "lightning",
    example: (
      <div className="selectedWord">
        <span className="selectedLetter">
          A<span className="letterPoints">1</span>
        </span>
        <span className="selectedLetter lightning">
          B<span className="letterPoints">3</span>
        </span>
        <span className="selectedLetter">
          L<span className="letterPoints">1</span>
        </span>
        <span className="selectedLetter">
          A<span className="letterPoints">1</span>
        </span>
      </div>
    ),
  },
  mirrored: {
    cssClass: "mirrored",
    example: (
      <div className="selectedWord">
        <span className="selectedLetter mirrored">
          A<span className="letterPoints">1</span>
        </span>
        <span className="selectedLetter mirrored">
          B<span className="letterPoints">3</span>
        </span>
        <span className="selectedLetter mirrored">
          L<span className="letterPoints">1</span>
        </span>
        <span className="selectedLetter mirrored">
          A<span className="letterPoints">1</span>
        </span>
      </div>
    ),
  },
};

export const getMechanicInfo = (key: string): MechanicInfo | null => {
  const mechanicKey = key.toLowerCase() as MechanicKey;
  if (MECHANICS_INFO[mechanicKey]) {
    return {
      key: mechanicKey,
      ...MECHANICS_INFO[mechanicKey],
    };
  }
  return null;
};

export default MECHANICS_INFO;
