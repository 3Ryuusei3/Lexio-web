// New component: DifficultySelector.tsx
import { useTranslation } from "react-i18next";

import Difficulty from "../types/Difficulty";
import Tooltip from "./Tooltip";

interface DifficultySelectorProps {
  gameDifficulty: Difficulty;
  onDifficultyChange: (difficulty: Difficulty) => void;
  showDailyChallenge?: boolean;
  onDailyChallengeClick?: () => void;
  loadingDaily?: boolean;
  isDailyChallengeSelected?: boolean;
}

export default function DifficultySelector({
  gameDifficulty,
  onDifficultyChange,
  showDailyChallenge = false,
  onDailyChallengeClick,
  loadingDaily = false,
  isDailyChallengeSelected = false,
}: DifficultySelectorProps) {
  const { t } = useTranslation();

  const handleDifficulty = (difficulty: Difficulty) => {
    onDifficultyChange(difficulty);
  };

  return (
    <div className="difficulty-selector difficulty-selector--four">
      <button
        className={`btn ${gameDifficulty === "kids" && !isDailyChallengeSelected ? "selected" : ""} btn--sm btn--kids`}
        onClick={() => handleDifficulty("kids")}
      >
        {t("difficulties.kids")}
        <small className="difficulty-hint">{t("difficulties.hints.kids")}</small>
      </button>
      <button
        className={`btn ${gameDifficulty === "easy" && !isDailyChallengeSelected ? "selected" : ""} btn--sm btn--win`}
        onClick={() => handleDifficulty("easy")}
      >
        {t("difficulties.easy")}
        <small className="difficulty-hint">{t("difficulties.hints.easy")}</small>
      </button>
      <button
        className={`btn ${gameDifficulty === "medium" && !isDailyChallengeSelected ? "selected" : ""} btn--sm`}
        onClick={() => handleDifficulty("medium")}
      >
        {t("difficulties.medium")}
        <small className="difficulty-hint">{t("difficulties.hints.medium")}</small>
      </button>
      <button
        className={`btn ${gameDifficulty === "hard" && !isDailyChallengeSelected ? "selected" : ""} btn--sm btn--lose`}
        onClick={() => handleDifficulty("hard")}
      >
        {t("difficulties.hard")}
        <small className="difficulty-hint">{t("difficulties.hints.hard")}</small>
      </button>
      {showDailyChallenge && onDailyChallengeClick && (
        <button
          className={`btn btn--sm btn--daily ${isDailyChallengeSelected ? "selected" : ""}`}
          onClick={onDailyChallengeClick}
          disabled={loadingDaily}
        >
          {t("dailyChallenge.button")}
          <small className="difficulty-hint">
            {t("difficulties.hints.daily")}
          </small>
        </button>
      )}
      <Tooltip message={t("difficulties.tooltip")}>
        <div className="info-icon">i</div>
      </Tooltip>
    </div>
  );
}
