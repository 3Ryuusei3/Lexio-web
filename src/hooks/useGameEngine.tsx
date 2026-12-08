import { useMemo } from 'react';
import GameEngine from '../domain/game/GameEngine';
import { usePlayLanguage } from "../i18n/playLanguage";

/**
 * Hook para usar el GameEngine con el idioma actual
 */
export const useGameEngine = () => {
  const playLanguage = usePlayLanguage();
  
  const gameEngine = useMemo(() => {
    return new GameEngine(playLanguage);
  }, [playLanguage]);
  
  return gameEngine;
};

export default useGameEngine;
