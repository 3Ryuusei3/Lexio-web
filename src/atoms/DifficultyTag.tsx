import { useTranslation } from "react-i18next";

import Difficulty from "../types/Difficulty";
import { useActiveMode } from "../modes";

interface DifficultyTagProps {
  gameDifficulty: Difficulty;
}

const difficultyClass = (d: Difficulty) =>
  d === "kids"
    ? "btn--kids"
    : d === "easy"
      ? "btn--win"
      : d === "hard"
        ? "btn--lose"
        : d === "daily"
          ? "btn--daily"
          : "";

/** Game's tags: RETO DIARIO when it is the daily challenge, and the
 *  difficulty */
export default function DifficultyTag({ gameDifficulty }: DifficultyTagProps) {
  const { t } = useTranslation();
  const mode = useActiveMode();
  // A board from an older app may still say "daily" as its difficulty
  const isDaily = mode.id === "daily" || gameDifficulty === "daily";
  const difficulty = gameDifficulty === "daily" ? null : gameDifficulty;

  const chip = (d: Difficulty, label: string, short: string) => (
    <button
      className={`btn btn--deco btn--xs mx-auto difficulty-chip ${difficultyClass(d)}`}
    >
      {/* Full name, and a short one for tight spots (phones, see CSS) */}
      <span className="difficulty-tag__long">{label}</span>
      <span className="difficulty-tag__short" aria-hidden="true">
        {short}
      </span>
    </button>
  );

  const difficultyChip =
    difficulty &&
    chip(
      difficulty,
      t(`difficulties.${difficulty}`),
      t(`difficulties.short.${difficulty}`),
    );

  // BABEL needs no tag of its own: its screens already say it
  if (!isDaily) return difficultyChip;

  return (
    <span className="mode-tags">
      {chip("daily", t("difficulties.daily"), t("difficulties.short.daily"))}
      {difficultyChip}
    </span>
  );
}
