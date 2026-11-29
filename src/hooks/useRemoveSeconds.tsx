import { useEffect, useState } from 'react';
import useGameStore from '../store/useGameStore';
import { useActiveMode } from '../modes';

const useRemoveSeconds = () => {
  const {
    gameTime,
    setGameTime,
    lastLevelWords,
    levelsToAdvance,
    setNumberOfPerfectRounds,
    setNumberOfRounds,
  } = useGameStore();
  const mode = useActiveMode();
  const [secondsRemoved, setSecondsRemoved] = useState(0);

  const isPerfect = lastLevelWords.every((word) => word.guessed);

  useEffect(() => {
    setNumberOfRounds((prev) => prev + 1);

    // Modes that don't carry the time over (daily challenge)
    if (!mode.secondsAfterRound) {
       return;
    }

    if (isPerfect) {
      setNumberOfPerfectRounds((prev) => prev + 1);
    }

    const delta = mode.secondsAfterRound({ levelsToAdvance, isPerfect, gameTime });
    if (delta !== 0) setGameTime((prev) => prev + delta);
    setSecondsRemoved(delta < 0 ? -delta : 0);
    // Once per lobby
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return secondsRemoved;
};

export default useRemoveSeconds;
