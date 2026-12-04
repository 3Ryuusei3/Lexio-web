import { useEffect } from "react";

import useGameStore from "../store/useGameStore";
import { useActiveMode, useLevelConfig } from "../modes";

import Mechanics from "../types/Mechanics";

/** Draws this level's challenges from the active mode's chances */
const useSetMechanics = (
  gameMechanics: Mechanics,
  level: number,
  shouldGenerate: boolean = true,
) => {
  const setGameMechanics = useGameStore((state) => state.setGameMechanics);
  const { mechanicChances } = useLevelConfig(level);
  const mode = useActiveMode();

  useEffect(() => {
    // No generar mecánicas si no se debe (ej: daily challenge)
    if (!shouldGenerate) {
      return;
    }

    // Modes that draw exact counts (INFINITO arcade) do it themselves
    const newMechanics = mode.drawMechanics
      ? mode.drawMechanics(level, gameMechanics)
      : (Object.keys(mechanicChances) as (keyof Mechanics)[]).reduce(
          (acc, key) => {
            const random = Math.floor(Math.random() * 100);
            return { ...acc, [key]: random < (mechanicChances[key] ?? 0) };
          },
          {} as Mechanics,
        );
    setGameMechanics({ ...gameMechanics, ...newMechanics });
    // Drawn once per screen (as before), when it applies
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldGenerate]);
};

export default useSetMechanics;
