import { useState } from "react";
import { useTranslation } from "react-i18next";

import type { GameModeId } from "../modes/types";
import type Difficulty from "../types/Difficulty";
import useGameStore from "../store/useGameStore";
import { MODE_SYMBOL } from "./modeSymbols";
import Chevron from "./Chevron";
import Modal from "./Modal";
import TopScores from "./TopScores";

type RankedMode = Extract<GameModeId, "arcade" | "babel" | "sprint" | "daily">;
// (CLÁSICO's, an old mode, only in its own menu)
const RANKED: RankedMode[] = ["arcade", "babel", "sprint", "daily"];
const DIFFICULTIES: Difficulty[] = ["kids", "easy", "medium", "hard"];

/** Which difficulty's ranking it is, in its colour: a tap opens the four */
export function RankingDifficulty({
  active,
  onChange,
}: {
  active: Difficulty;
  onChange: (d: Difficulty) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const title = t("dailyChallenge.info.difficulty");
  return (
    <>
      <button
        type="button"
        className={`ranking-pick ranking-pick--${active}`}
        aria-haspopup="dialog"
        aria-label={`${title}: ${t(`difficulties.${active}`)}`}
        onClick={() => setOpen(true)}
      >
        {t(`difficulties.${active}`)}
        <Chevron width={4} />
      </button>
      {open && (
        <Modal className="ranking-pick-modal" label={title} onClose={() => setOpen(false)}>
          <h2>{title}</h2>
          {DIFFICULTIES.map((d) => (
            <button
              key={d}
              type="button"
              className={`ranking-pick ranking-pick--${d} ${d === active ? "is-active" : ""}`}
              aria-pressed={d === active}
              onClick={() => {
                onChange(d);
                setOpen(false);
              }}
            >
              {t(`difficulties.${d}`)}
            </button>
          ))}
        </Modal>
      )}
    </>
  );
}

/** Phones, RANKING: each mode's, on the one last played */
export default function RankingHome({
  challengeNumber,
  dailyDifficulty,
  dailyPlayed,
}: {
  /** Today's challenge (undefined: not loaded) */
  challengeNumber?: number;
  dailyDifficulty?: Difficulty;
  dailyPlayed: boolean;
}) {
  const { t } = useTranslation();
  const lastMode = useGameStore((s) => s.gameMode);
  const lastDifficulty = useGameStore((s) => s.gameDifficulty);
  const [mode, setMode] = useState<RankedMode>(
    () => RANKED.find((m) => m === lastMode) ?? "arcade",
  );
  const [difficulty, setDifficulty] = useState<Difficulty>(
    DIFFICULTIES.includes(lastDifficulty) ? lastDifficulty : "easy",
  );
  const isDaily = mode === "daily";
  return (
    <div className={`ranking-home ${isDaily && dailyPlayed ? "has-note" : ""}`}>
      {/* Their symbols; the one on screen, with its name */}
      <div className="ranking-home__modes" role="tablist">
        {RANKED.map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={m === mode}
            aria-label={t(`modes.${m}`)}
            className={`ranking-home__mode home-mode--${m} ${m === mode ? "is-active" : ""}`}
            onClick={() => setMode(m)}
          >
            <span className="ranking-home__symbol" aria-hidden="true">
              {MODE_SYMBOL[m]}
            </span>
            {m === mode && t(`modes.${m}`)}
          </button>
        ))}
      </div>
      <div className="score__container--box dark w100 mobile-ranking">
        <TopScores
          key={mode}
          mode={isDaily ? "infinite" : mode}
          difficulty={isDaily ? "daily" : difficulty}
          challengeNumber={isDaily ? challengeNumber : undefined}
          dailyDifficulty={dailyDifficulty}
          loading={isDaily && !challengeNumber}
          lead={<RankingDifficulty active={difficulty} onChange={setDifficulty} />}
        />
        {isDaily && dailyPlayed && (
          <p className="daily-retry-note">{t("dailyChallenge.retryNote")}</p>
        )}
      </div>
    </div>
  );
}
