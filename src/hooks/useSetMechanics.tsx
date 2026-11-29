import { useEffect } from "react";

import useGameStore from "../store/useGameStore";
import { useLevelConfig } from "../modes";

import Mechanics from "../types/Mechanics";

/** Draws this level's challenges from the active mode's chances */
const useSetMechanics = (
  gameMechanics: Mechanics,
  level: number,
  shouldGenerate: boolean = true,
) => {
  const setGameMechanics = useGameStore((state) => state.setGameMechanics);
  const { mechanicChances } = useLevelConfig(level);

  useEffect(() => {
    // No generar mecánicas si no se debe (ej: daily challenge)
    if (!shouldGenerate) {
      return;
    }

    const newMechanics = (
      Object.keys(mechanicChances) as (keyof Mechanics)[]
    ).reduce((acc, key) => {
      const random = Math.floor(Math.random() * 100);
      return { ...acc, [key]: random < mechanicChances[key] };
    }, {} as Mechanics);
    setGameMechanics({ ...gameMechanics, ...newMechanics });
    // Drawn once per screen (as before), when it applies
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldGenerate]);
};

export default useSetMechanics;
