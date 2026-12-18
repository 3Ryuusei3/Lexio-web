/**
 * INFINITO arcade: its score goes to run_scores (mode "arcade"), ranked by
 * points. Used when the game is lost and when the player gives up.
 */

import { insertRunScore } from "../../services/runScores";
import useArcadeStore from "../../store/useArcadeStore";
import useGameStore from "../../store/useGameStore";
import { soloPlayName } from "../../utils/soloName";
import { getPlayLanguage } from "../../i18n/playLanguage";

/** A room's game: the group's name, the room and who played */
export interface ArcadeRoomSave {
  name: string;
  code: string;
  players: string[];
}

export function saveArcadeScore(score: number, room?: ArcadeRoomSave) {
  const game = useGameStore.getState();
  const { run, startedAt } = useArcadeStore.getState();
  insertRunScore({
    mode: "arcade",
    difficulty: game.gameDifficulty,
    language: getPlayLanguage(),
    name: room ? room.name : soloPlayName(),
    players: room ? "multi" : "single",
    score,
    level: game.level,
    won: false,
    durationMs: Date.now() - startedAt,
    details: {
      livesUsed: run.livesUsed,
      rounds: game.numberOfRounds,
      perfects: game.numberOfPerfectRounds,
      // Where the points came from, for the history (December 2026; older
      // games don't have it)
      breakdown: run.totals,
      ...(room ? { room: room.code, players: room.players } : {}),
    },
  })
    .then(({ error }) => {
      if (error) console.error("Error saving arcade score:", error);
    })
    .catch((error) => console.error("Error saving arcade score:", error));
}
