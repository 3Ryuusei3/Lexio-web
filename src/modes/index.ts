import { useMemo } from "react";

import useGameStore from "../store/useGameStore";
import Difficulty from "../types/Difficulty";

import infiniteMode from "./infinite";
import arcadeMode from "./arcade";
import dailyMode from "./daily";
import babelMode from "./babel";
import fiestaMode from "./fiesta";
import sprintMode from "./sprint";
import { computeEffects } from "./babel/cards";
import useBabelStore from "../store/useBabelStore";
import useArcadeStore from "../store/useArcadeStore";
import type { GameModeDefinition, GameModeId, LevelConfig } from "./types";
import { useGroupSize } from "./groupGoal";
import { usePlayLanguage } from "../i18n/playLanguage";

export type * from "./types";

const MODES: Partial<Record<GameModeId, GameModeDefinition>> = {
  infinite: infiniteMode,
  arcade: arcadeMode,
  daily: dailyMode,
  babel: babelMode,
  fiesta: fiestaMode,
  sprint: sprintMode,
};

/** Modes this version of the app can play (sent when joining a room) */
export const SUPPORTED_MODES = Object.keys(MODES) as GameModeId[];

export const isGameModeId = (id: unknown): id is GameModeId =>
  typeof id === "string" && id in MODES;

export const getMode = (id: GameModeId): GameModeDefinition =>
  MODES[id] ?? infiniteMode;

/** A board from an older app may still say difficulty "daily" */
export const resolveMode = (
  gameMode: GameModeId,
  difficulty: Difficulty,
): GameModeDefinition =>
  difficulty === "daily" ? dailyMode : getMode(gameMode);

/** In the database the daily challenge is still the difficulty "daily"
 *  (rankings and older apps rely on it): the one place that translates */
export const dbDifficulty = (
  gameMode: GameModeId,
  difficulty: Difficulty,
): Difficulty => (gameMode === "daily" ? "daily" : difficulty);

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
  const playLanguage = usePlayLanguage();
  const level = levelOverride ?? storeLevel;
  // BABEL: the cards change the rules
  const cards = useBabelStore((s) => s.cards);
  const effects = useMemo(
    () => (mode.id === "babel" ? computeEffects(cards) : undefined),
    [mode.id, cards],
  );
  // INFINITO arcade: its era rules come from the game's seed (rooms: the
  // room's code)
  const arcadeSeed = useArcadeStore((s) => (mode.id === "arcade" ? s.run.ruleSeed : 0));
  const players = useGameStore((s) => s.players);
  const roomCode = useGameStore((s) => s.roomCode);
  // INFINITO and BABEL: the goal moves with how many play
  const groupSize = useGroupSize();
  return useMemo(
    () =>
      mode.levelConfig(level, { language: playLanguage, difficulty, effects }),
    // (the arcade's rules read the stores: they change with these)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mode, level, playLanguage, difficulty, effects, arcadeSeed, players, roomCode, groupSize],
  );
};
