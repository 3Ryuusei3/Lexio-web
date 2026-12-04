import { useState } from "react";
import { dailyHasLightning } from "../utils/dailyLightning";
import {
  getDailyChallenge,
  checkIfAlreadyPlayed,
} from "../services/dailyChallenge";
import useGameStore from "../store/useGameStore";
import { soloPlayName } from "../utils/soloName";
import DailyChallenge from "../types/DailyChallenge";

export default function useDailyChallenge() {
  const [dailyChallenge, setDailyChallenge] = useState<DailyChallenge | null>(
    null,
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // null = not checked yet (the "not played" tag waits for the answer, so it
  // never flashes for someone who already played)
  const [playedCheck, setPlayedCheck] = useState<boolean | null>(null);

  const {
    setPlayers,
    setGameDifficulty,
    setGameMode,
    setCurrentChallengeNumber,
    setDailyChallengeWord,
    setDailyChallengeInitialTime,
    setGameMechanics,
    setGameTime,
    setLevel,
    setTotalPoints,
    setNumberOfPerfectRounds,
    setNumberOfRounds,
    setPreviousRoundsWords,
    setMode,
  } = useGameStore();

  const loadDailyChallenge = async () => {
    setLoading(true);
    setError(null);
    // Unknown again until the answer (the name may have changed)
    setPlayedCheck(null);

    try {
      const { data, error: err } = await getDailyChallenge();

      if (err || !data) {
        setError("No se pudo cargar el reto diario");
        return;
      }

      setDailyChallenge(data);

      const name = soloPlayName();
      setPlayedCheck(
        name ? await checkIfAlreadyPlayed(name, data.challenge_number) : false,
      );
    } catch (err) {
      setError("Error cargando reto diario");
    } finally {
      setLoading(false);
    }
  };

  const startDailyChallenge = () => {
    if (!dailyChallenge) return;

    setPlayers("single");
    setGameMode("daily");
    // Played with the challenge's word list
    setGameDifficulty(dailyChallenge.difficulty);
    setCurrentChallengeNumber(dailyChallenge.challenge_number);
    setDailyChallengeWord(dailyChallenge.word);

    setGameMechanics({
      hidden: dailyChallenge.has_hidden_letter,
      fake: dailyChallenge.has_fake_letter,
      dark: dailyChallenge.has_dark_mode,
      still: dailyChallenge.has_still_mode,
      first: dailyChallenge.has_first_letter,
      mirrored: false,
      lightning: dailyHasLightning(dailyChallenge),
    });

    setGameTime(dailyChallenge.time_seconds);
    setDailyChallengeInitialTime(dailyChallenge.time_seconds);

    setLevel(1);
    setTotalPoints(0);
    setNumberOfPerfectRounds(0);
    setNumberOfRounds(0);
    setPreviousRoundsWords([]);

    setMode("loading");
  };

  return {
    dailyChallenge,
    loading,
    error,
    alreadyPlayed: playedCheck === true,
    playedCheck,
    loadDailyChallenge,
    startDailyChallenge,
  };
}
