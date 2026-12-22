import { computeEffects } from "../modes/babel/cards";
import { runPoints } from "../modes/babel/economy";
import type { SavedGame } from "./savedGame";

/** Its points as the game showed them (BABEL: its floors × its multiplier,
 *  as on its screens) */
export const savedPoints = (saved: SavedGame) => {
  const b = saved.babel;
  if (saved.gameMode !== "babel") return Math.round(saved.game.totalPoints);
  if (!b) return 0;
  try {
    return Math.round(runPoints(b.results ?? [], computeEffects(b.cards ?? [])));
  } catch {
    return Math.round(b.totalPoints ?? 0);
  }
};

/** NIVEL 7 / PISO 4 (BABEL: the floor that comes next); label: its text's key */
export const savedWhere = (saved: SavedGame): { label: string; value: number } =>
  saved.gameMode === "babel"
    ? { label: "savedGame.floorLabel", value: (saved.babel?.floor ?? 0) + 1 }
    : { label: "common.level", value: saved.game.level };
