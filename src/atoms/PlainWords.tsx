/**
 * The round's words in the screens of CLÁSICO and RETO DIARIO, as INFINITO's
 * and BABEL's: each found one in its tile with its points (its letters, and
 * the golden prize in the daily).
 */
import { useMemo } from "react";

import { getLanguageConstants } from "../constant";
import { plainWordScores } from "../domain/wordReasons";
import { usePlayLanguage } from "../i18n/playLanguage";
import type Word from "../types/Word";
import PointsWords from "./PointsWords";

export default function PlainWords({ words, playerName }: { words: Word[]; playerName?: string }) {
  const language = usePlayLanguage();
  const scores = useMemo(
    () => plainWordScores(words, getLanguageConstants(language).POINTS_PER_LETTER as Record<string, number>),
    [words, language],
  );
  const total = Object.values(scores).reduce((sum, s) => sum + s.p, 0);
  return <PointsWords why words={words} scores={scores} total={total} playerName={playerName} />;
}
