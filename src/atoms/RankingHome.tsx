import { useState } from "react";
import { useTranslation } from "react-i18next";

import type { GameModeId } from "../modes/types";
import type Difficulty from "../types/Difficulty";
import useGameStore from "../store/useGameStore";
import { usePlayLanguage } from "../i18n/playLanguage";
import { MODE_SYMBOL } from "./ModePicker";
import SegmentedTabs from "./SegmentedTabs";
import TopScores from "./TopScores";

type RankedMode = Extract<GameModeId, "arcade" | "babel" | "sprint" | "daily">;
// (CLÁSICO's, an old mode, only in its own menu)
const RANKED: RankedMode[] = ["arcade", "babel", "sprint", "daily"];
const DIFFICULTIES: Difficulty[] = ["kids", "easy", "medium", "hard"];

/** A ranking's difficulties, each in its colour */
export function RankingDifficulties({
  active,
  onChange,
}: {
  active: Difficulty;
  onChange: (d: Difficulty) => void;
}) {
  const { t } = useTranslation();
  return (
    <SegmentedTabs
      tabs={DIFFICULTIES.map((d) => ({
        key: d,
        label: t(`difficulties.${d}`),
        className: `segmented-tabs__tab--${d}`,
      }))}
      active={active}
      onChange={onChange}
      size="sm"
    />
  );
}

/** Phones, RANKING: each mode's, on the one last played */
export default function RankingHome({
  challengeNumber,
  dailyPlayed,
}: {
  /** Today's challenge (undefined: not loaded) */
  challengeNumber?: number;
  dailyPlayed: boolean;
}) {
  const { t } = useTranslation();
  const lastMode = useGameStore((s) => s.gameMode);
  const lastDifficulty = useGameStore((s) => s.gameDifficulty);
  // (no daily challenge in English)
  const withDaily = usePlayLanguage() !== "en";
  const modes = RANKED.filter((m) => m !== "daily" || withDaily);
  const [mode, setMode] = useState<RankedMode>(
    () => modes.find((m) => m === lastMode) ?? "arcade",
  );
  const [difficulty, setDifficulty] = useState<Difficulty>(
    DIFFICULTIES.includes(lastDifficulty) ? lastDifficulty : "easy",
  );
  const isDaily = mode === "daily";
  return (
    <div className="ranking-home">
      <div className="segmented-tabs ranking-home__modes" role="tablist">
        {modes.map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={m === mode}
            className={`segmented-tabs__tab home-mode--${m} ${m === mode ? "is-active" : ""}`}
            onClick={() => setMode(m)}
          >
            <span className="ranking-home__symbol" aria-hidden="true">
              {MODE_SYMBOL[m]}
            </span>
            {t(`modes.${m}`)}
          </button>
        ))}
      </div>
      <div className="score__container--box dark w100 mobile-ranking">
        {!isDaily && (
          <RankingDifficulties active={difficulty} onChange={setDifficulty} />
        )}
        <TopScores
          key={mode}
          periodTabs
          mode={isDaily ? "infinite" : mode}
          difficulty={isDaily ? "daily" : difficulty}
          challengeNumber={isDaily ? challengeNumber : undefined}
          loading={isDaily && !challengeNumber}
        />
        {isDaily && dailyPlayed && (
          <p className="daily-retry-note">{t("dailyChallenge.retryNote")}</p>
        )}
      </div>
    </div>
  );
}
