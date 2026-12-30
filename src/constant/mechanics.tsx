import HiddenLetterIcon from "../atoms/HiddenLetterIcon";
import Mechanics from "../types/Mechanics";

export type MechanicKey = keyof Mechanics;

/** A challenge's example (its texts: mechanicInfo.<key> in the i18n files) */
export interface MechanicInfo {
  key: MechanicKey;
  cssClass: string;
  example: JSX.Element;
  /** The same example once the challenge is revealed (the tangled letter
   *  never is) */
  revealed?: JSX.Element;
}

// A row of tiles: [letter, extra class] (the hidden one: its icon)
const tiles = (row: [string, string?][]) => (
  <div className="selectedWord">
    {row.map(([letter, cls], i) => (
      <span key={i} className={`selectedLetter ${cls ?? ""}`}>
        {cls === "hidden" && letter === "?" ? <HiddenLetterIcon /> : letter}
        <span className="letterPoints">{letter === "B" ? 3 : 1}</span>
      </span>
    ))}
  </div>
);
// The list as it looks: each word, its first letter and «?» (or all of it)
const firstList = (words: string[], all: boolean) => (
  <ul className="mechanic-first-ex">
    {words.map((w) => (
      <li key={w}>
        <b>{w[0]}</b>
        {all ? w.slice(1) : "?".repeat(w.length - 1)}
      </li>
    ))}
  </ul>
);
// (4+ letters, as in the game)
const FIRST_WORDS = ["ALBA", "BALA", "ALBAS"];
// Relámpago: its tile, and the list's letters going dark (a flash, then
// dark for a moment, over and over: what happens in the game)
const lightningList = (on: boolean) => (
  <div className="mechanic-lightning-ex">
    {tiles([["A"], on ? ["B", "lightning"] : ["B"], ["L"], ["A"]])}
    <ul className={`mechanic-first-ex ${on ? "is-striking" : ""}`}>
      {FIRST_WORDS.map((w) => (
        <li key={w} data-word={w}>{w}</li>
      ))}
    </ul>
  </div>
);

/** Each challenge's example, and (the ones that are revealed mid-round) how
 *  the same tiles look once it is */
const MECHANICS_INFO: Record<MechanicKey, Omit<MechanicInfo, "key">> = {
  dark: {
    cssClass: "dark",
    example: tiles([["A"], ["B"], ["L", "dark"], ["A"]]),
    revealed: tiles([["A"], ["B"], ["L", "dark-outline"], ["A"]]),
  },
  fake: {
    cssClass: "lost",
    // (it looks like any other letter until it is revealed)
    example: tiles([["A"], ["B"], ["S"], ["A"]]),
    revealed: tiles([["A"], ["B"], ["S", "fake"], ["A"]]),
  },
  hidden: {
    cssClass: "highlight",
    example: tiles([["?", "hidden"], ["B"], ["L"], ["A"]]),
    revealed: tiles([["S", "hidden"], ["B"], ["L"], ["A"]]),
  },
  still: {
    cssClass: "still",
    example: tiles([["A"], ["B"], ["L", "still"], ["A"]]),
  },
  first: {
    cssClass: "won",
    example: firstList(FIRST_WORDS, false),
    revealed: firstList(FIRST_WORDS, true),
  },
  lightning: {
    cssClass: "lightning",
    example: lightningList(true),
    revealed: lightningList(false),
  },
  mirrored: {
    cssClass: "mirrored",
    example: tiles([["A", "mirrored"], ["B", "mirrored"], ["L", "mirrored"], ["A", "mirrored"]]),
    revealed: tiles([["A"], ["B"], ["L"], ["A"]]),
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
