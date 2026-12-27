import { useEffect, useState } from 'react';
import useGameFields from '../store/useGameFields';
import { useActiveMode } from '../modes';
import { getResumedLobby, noteLobbySecondsRemoved } from '../utils/savedGame';

const useRemoveSeconds = () => {
  const {
    gameTime,
    setGameTime,
    lastLevelWords,
    levelsToAdvance,
    setNumberOfPerfectRounds,
    setNumberOfRounds,
  } = useGameFields(
    'gameTime',
    'setGameTime',
    'lastLevelWords',
    'levelsToAdvance',
    'setNumberOfPerfectRounds',
    'setNumberOfRounds',
  );
  const mode = useActiveMode();
  // A lobby back from a saved game: its round was already counted
  const [resumed] = useState(getResumedLobby);
  const [secondsRemoved, setSecondsRemoved] = useState(resumed?.secondsRemoved ?? 0);

  const isPerfect = lastLevelWords.every((word) => word.guessed);

  useEffect(() => {
    if (resumed) return;
    setNumberOfRounds((prev) => prev + 1);

    // Modes that don't carry the time over (daily challenge)
    if (!mode.secondsAfterRound) {
       noteLobbySecondsRemoved(0);
       return;
    }

    if (isPerfect) {
      setNumberOfPerfectRounds((prev) => prev + 1);
    }

    const delta = mode.secondsAfterRound({ levelsToAdvance, isPerfect, gameTime });
    if (delta !== 0) setGameTime((prev) => prev + delta);
    setSecondsRemoved(delta < 0 ? -delta : 0);
    noteLobbySecondsRemoved(delta < 0 ? -delta : 0);
    // Once per lobby
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return secondsRemoved;
};

export default useRemoveSeconds;
