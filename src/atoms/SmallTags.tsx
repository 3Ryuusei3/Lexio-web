/**
 * Small tags that say which game it was: its difficulty (the game's chip,
 * in its colour) and the words' language (neutral, outlined). The same in
 * the history and over the rankings.
 */
import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";

// The game's chips' colours (DifficultyTag)
const DIFFICULTY_TONE: Record<string, string> = {
  kids: "var(--clr-still)",
  easy: "var(--clr-win)",
  medium: "var(--clr-accent-primary)",
  hard: "var(--clr-lose)",
};

export function DifficultyPill({ difficulty }: { difficulty: string }) {
  const { t } = useTranslation();
  return (
    <span
      className="history-tag history-tag--difficulty"
      style={{ "--tag": DIFFICULTY_TONE[difficulty] ?? "var(--clr-accent-primary)" } as CSSProperties}
    >
      {t(`difficulties.${difficulty}`)}
    </span>
  );
}

export function LanguagePill({ language }: { language: string }) {
  return <span className="history-tag history-tag--language">{language.toUpperCase()}</span>;
}
