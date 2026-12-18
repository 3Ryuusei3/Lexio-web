/**
 * A golden word found (INFINITO, BABEL): the golden hints' sound, each time
 * the words with a golden hint grow (`count`). No sign: the gold letters
 * falling on the board are the show.
 */
import { useEffect, useRef } from "react";

import { sfx } from "../utils/sfx";

export default function useGoldHintsSound(count: number) {
  const last = useRef(count);
  useEffect(() => {
    const grew = count > last.current;
    last.current = count;
    if (grew) sfx("goldHints", { volume: 0.8 });
  }, [count]);
}
