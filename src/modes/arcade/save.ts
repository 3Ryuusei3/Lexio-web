/**
 * INFINITO arcade: its score goes to run_scores (mode "arcade"), ranked by
 * points. Used when the game is lost and when the player gives up.
 */
import i18n from "i18next";

import { insertRunScore } from "../../services/runScores";
import useArcadeStore from "../../store/useArcadeStore";
import useGameStore from "../../store/useGameStore";
import { soloPlayName } from "../../utils/soloName";

export function saveArcadeScore(score: number) {
  const game = useGameStore.getState();
  const { run, startedAt } = useArcadeStore.getState();
  insertRunScore({
    mode: "arcade",
    difficulty: game.gameDifficulty,
    language: i18n.language,
    name: soloPlayName(),
    players: "single",
    score,
    level: game.level,
    won: false,
    durationMs: Date.now() - startedAt,
    details: {
      racha: run.racha,
      bestRacha: run.bestRacha,
      livesUsed: run.livesUsed,
      rounds: game.numberOfRounds,
      perfects: game.numberOfPerfectRounds,
    },
  })
    .then(({ error }) => {
      if (error) console.error("Error saving arcade score:", error);
    })
    .catch((error) => console.error("Error saving arcade score:", error));
}
