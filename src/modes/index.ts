import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import useGameStore from "../store/useGameStore";
import Difficulty from "../types/Difficulty";

import infiniteMode from "./infinite";
import dailyMode from "./daily";
import type { GameModeDefinition, GameModeId, LevelConfig } from "./types";

export type * from "./types";

const MODES: Partial<Record<GameModeId, GameModeDefinition>> = {
  infinite: infiniteMode,
  daily: dailyMode,
};

/** Modes this version of the app can play (sent when joining a room) */
export const SUPPORTED_MODES = Object.keys(MODES) as GameModeId[];

export const isGameModeId = (id: unknown): id is GameModeId =>
  typeof id === "string" && id in MODES;

export const getMode = (id: GameModeId): GameModeDefinition =>
  MODES[id] ?? infiniteMode;

/** The daily challenge is still chosen as the difficulty "daily" */
export const resolveMode = (
  gameMode: GameModeId,
  difficulty: Difficulty,
): GameModeDefinition =>
  difficulty === "daily" ? dailyMode : getMode(gameMode);

export const useActiveMode = (): GameModeDefinition => {
  const gameMode = useGameStore((s) => s.gameMode);
  const difficulty = useGameStore((s) => s.gameDifficulty);
  return resolveMode(gameMode, difficulty);
};

/** Rules of the given level (by default the current one) */
export const useLevelConfig = (levelOverride?: number): LevelConfig => {
  const mode = useActiveMode();
  const storeLevel = useGameStore((s) => s.level);
  const difficulty = useGameStore((s) => s.gameDifficulty);
  const { i18n } = useTranslation();
  const level = levelOverride ?? storeLevel;
  return useMemo(
    () => mode.levelConfig(level, { language: i18n.language, difficulty }),
    [mode, level, i18n.language, difficulty],
  );
};
