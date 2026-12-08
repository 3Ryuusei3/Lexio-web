/** Every FIESTA game, by id */
import { correcta, desorden, existe, intrusa, rellena, type GameDef } from "./games";
import { bailan, compartir, masLarga, mentira, patata, pesca, sinLaE, tictac } from "./games2";
import { enOrden, memoriza } from "./games3";
import { ahorcado } from "./games4";
import { destapa, escalera, lexidle, parejas } from "./games5";
import type { FiestaGameId } from "./types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const GAMES: Record<FiestaGameId, GameDef<any>> = {
  existe,
  intrusa,
  desorden,
  rellena,
  sinLaE,
  correcta,
  memoriza,
  enOrden,
  bailan,
  patata,
  masLarga,
  tictac,
  mentira,
  compartir,
  pesca,
  ahorcado,
  destapa,
  escalera,
  lexidle,
  parejas,
};

/** Games a party can play (not the retired ones) */
export const PLAYABLE_GAMES = (Object.keys(GAMES) as FiestaGameId[]).filter((id) => !GAMES[id].retired);
export const SHORT_GAMES = PLAYABLE_GAMES.filter((id) => GAMES[id].kind === "short");
export const LONG_GAMES = PLAYABLE_GAMES.filter((id) => GAMES[id].kind === "long");
