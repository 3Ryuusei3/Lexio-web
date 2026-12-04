import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import SelectedWord from "../../atoms/SelectedWord";
import type { MechanicKey } from "../../modes/types";
import type Mechanics from "../../types/Mechanics";
import type ShuffledWordObjectType from "../../types/ShuffledWordObject";

const WORD = "lexio";
/** The demo shuffles this often, like a round */
const STEP_MS = 2600;
/** Orders the tiles go through (indexes into WORD); the E (1) never moves
 *  in the first three, so ENREDADA can use them as they are */
const ORDERS = [
  [0, 1, 2, 3, 4],
  [3, 1, 0, 4, 2],
  [4, 1, 3, 2, 0],
  [2, 1, 4, 0, 3],
];
const NO_MECHANICS: Mechanics = {
  fake: false,
  hidden: false,
  first: false,
  dark: false,
  still: false,
  mirrored: false,
  lightning: false,
};

const tile = (letter: string, extra: Partial<ShuffledWordObjectType> = {}): ShuffledWordObjectType => ({
  letter,
  isFake: false,
  isHidden: false,
  isDark: false,
  isCommon: false,
  isStill: false,
  isMirrored: false,
  ...extra,
});

/** The tiles of the demo at this step, and whether the letters already show
 *  as they are (the round's second half) */
function demoBoard(id: MechanicKey, step: number) {
  const order = ORDERS[step % ORDERS.length];
  // FALSA: the round's second half every other pair of steps (it turns red)
  const late = id === "fake" && step % 4 >= 2;
  const tiles = order.map((i, pos) =>
    tile(WORD[i], {
      isStill: id === "still" && i === 1,
      // OSCURA: a different letter each shuffle
      isDark: id === "dark" && pos === (step * 2 + 3) % WORD.length,
      isHidden: id === "hidden" && i === 2,
      isLightning: id === "lightning" && i === 3,
      isMirrored: id === "mirrored",
    }),
  );
  if (id === "fake") tiles.splice((step % 3) + 1, 0, tile("s", { isFake: true }));
  return { tiles, percentage: late ? 10 : 100 };
}

/** SOLO PRIMERA LETRA: found words show their first letter only */
function FirstLetterDemo() {
  const words = ["lexio", "exilo", "oli"];
  return (
    <ul
      className="wordlist arcade-demo__list"
      style={{ "--wordlist-rows": words.length, "--wordlist-columns": 1, "--letters": 5 } as React.CSSProperties}
    >
      {words.map((w) => (
        <li key={w} className="word active">
          <span className="wordLetters">
            {w.split("").map((l, i) => (
              <span key={i} className="letter">
                <span>{i === 0 ? l : "?"}</span>
              </span>
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** A new challenge, shown the way it looks in a round */
export function ChallengeDemo({ id }: { id: MechanicKey }) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (id === "first") return;
    const iv = setInterval(() => setStep((s) => s + 1), STEP_MS);
    return () => clearInterval(iv);
  }, [id]);
  const board = useMemo(() => demoBoard(id, step), [id, step]);
  if (id === "first") return <FirstLetterDemo />;
  return (
    <SelectedWord
      shuffledWordObject={board.tiles}
      percentage={board.percentage}
      gameMechanics={{ ...NO_MECHANICS, [id]: true }}
      SHOW_LETTERS_PERCENTAGE={50}
      calm
    />
  );
}

/** The era's new challenge: how it looks, what it does and a tip */
export default function ArcadeNewChallenge({ id }: { id: MechanicKey }) {
  const { t } = useTranslation();
  return (
    <div className={`arcade-newreto arcade-newreto--${id}`}>
      <div className="arcade-newreto__demo arcade-demo" aria-hidden="true">
        <ChallengeDemo id={id} />
      </div>
      <div className="arcade-newreto__text">
        <strong>
          {t(`mechanicChips.${id}.long`)}
          <span className="babel-card__badge">{t("arcade.new")}</span>
        </strong>
        <p>{t(`arcade.retoIntro.${id}.what`)}</p>
        <small>{t(`arcade.retoIntro.${id}.tip`)}</small>
      </div>
    </div>
  );
}
