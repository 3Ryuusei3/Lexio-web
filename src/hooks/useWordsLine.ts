import { useState } from "react";
import { useTranslation } from "react-i18next";

import type { PointsExtra } from "../atoms/PointsExtras";
import { ALL, hasReasons } from "../atoms/pointsWhyView";
import useGameStore from "../store/useGameStore";
import type Word from "../types/Word";
import type { WordScores } from "../types/WordScore";

/** The first line of a level's or floor's sum (PointsSheet): all its words.
 *  Tapped, it opens where their points come from, as their box's title does
 *  (`view`, for PointsWords). `of`: another level's words, not the last's */
export function useWordsLine(value: number, scores?: WordScores, of?: Word[]) {
  const { t } = useTranslation();
  const last = useGameStore((s) => s.lastLevelWords);
  const words = of ?? last;
  const [view, setView] = useState<string | null>(null);
  const n = words.filter((w) => w.guessed).length;
  const line: PointsExtra = {
    key: "words",
    label: t("wordPoints.sheet.words"),
    detail: n === words.length ? t("wordPoints.sheet.wordsAll", { n }) : t("wordPoints.sheet.wordsSome", { n, total: words.length }),
    value,
    onOpen: hasReasons(scores) ? () => setView((v) => (v === ALL ? null : ALL)) : undefined,
  };
  return { line, view, setView };
}
