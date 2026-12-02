import { useEffect, useRef } from "react";

import DifficultyTag from "./DifficultyTag";
import BabelPurse from "./BabelPurse";
import useBabelStore from "../store/useBabelStore";
import useGameStore from "../store/useGameStore";
import useMobileLayout from "../hooks/useMobileLayout";

/**
 * BABEL between floors: lives and coins always at the top of the box.
 * Phones: the lives on the top-left corner and the coins on the top-right,
 * on the box's edge either side of the ribbon. Desktop: right of the
 * difficulty, as two pills like the phones'.
 * `coins` overrides the run's (the score screen counts them up).
 */
export default function BabelTopPurse({ coins }: { coins?: number }) {
  const isMobile = useMobileLayout();
  const lives = useBabelStore((s) => s.lives);
  // A life won (room vote, shop): the pill beats
  const livesRef = useRef(lives);
  useEffect(() => {
    if (lives > livesRef.current) {
      document
        .querySelector(".babel-purse__lives")
        ?.animate?.(
          [{ scale: "1" }, { scale: "1.35" }, { scale: "1" }, { scale: "1.25" }, { scale: "1" }],
          { duration: 900, easing: "ease-in-out" },
        );
    }
    livesRef.current = lives;
  }, [lives]);
  const runCoins = useBabelStore((s) => s.coins);
  const gameDifficulty = useGameStore((s) => s.gameDifficulty);
  const shown = coins ?? runCoins;
  return isMobile ? (
    <BabelPurse className="babel-purse--corner" lives={lives} coins={shown} />
  ) : (
    <div className="difficulty-tag babel-top-purse">
      <DifficultyTag gameDifficulty={gameDifficulty} />
      <BabelPurse className="babel-purse--pills" lives={lives} coins={shown} />
    </div>
  );
}
