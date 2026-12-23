/**
 * What the room screens need to know about each FIESTA game (kind, teams,
 * retired), without the games themselves: the waiting room and the store
 * load with the app, the games' code only when a party starts (./registry,
 * pulled in by ./controller). A test checks it matches ./registry.
 */
import { ALL_GAMES, MIN_CUSTOM_GAMES, type FiestaGameId, type FiestaList, type FiestaTeam } from "./types";

export interface GameInfo {
  kind: "short" | "long";
  teams: FiestaTeam[];
  retired?: boolean;
}

export const GAME_INFO: Record<FiestaGameId, GameInfo> = {
  existe: { kind: "short", teams: ["todos", "juntos"] },
  intrusa: { kind: "short", teams: ["todos", "juntos"] },
  desorden: { kind: "short", teams: ["todos", "juntos"] },
  rellena: { kind: "short", teams: ["juntos", "todos"] },
  sinLaE: { kind: "short", teams: ["todos", "juntos"] },
  correcta: { kind: "short", teams: ["todos", "juntos"] },
  memoriza: { kind: "long", teams: ["todos", "juntos"] },
  enOrden: { kind: "long", teams: ["juntos"] },
  bailan: { kind: "long", teams: ["todos", "juntos"] },
  patata: { kind: "long", teams: ["juntos"] },
  masLarga: { kind: "long", teams: ["todos", "juntos"] },
  tictac: { kind: "long", teams: ["juntos", "todos"] },
  mentira: { kind: "long", teams: ["todos", "juntos"], retired: true },
  compartir: { kind: "long", teams: ["juntos"] },
  pesca: { kind: "long", teams: ["todos"] },
  ahorcado: { kind: "long", teams: ["todos", "juntos"] },
  destapa: { kind: "short", teams: ["todos", "juntos"] },
  escalera: { kind: "long", teams: ["juntos", "todos"] },
  lexidle: { kind: "long", teams: ["todos", "juntos"] },
  parejas: { kind: "long", teams: ["todos"] },
};

/** Games a party can play (not the retired ones) */
export const PLAYABLE_GAMES = (Object.keys(GAME_INFO) as FiestaGameId[]).filter((id) => !GAME_INFO[id].retired);
export const SHORT_GAMES = PLAYABLE_GAMES.filter((id) => GAME_INFO[id].kind === "short");
export const LONG_GAMES = PLAYABLE_GAMES.filter((id) => GAME_INFO[id].kind === "long");

/** A custom list with too few games plays as a mix (it shouldn't happen:
 *  the picker asks for at least MIN_CUSTOM_GAMES) */
export const usableCustom = (list: FiestaList, picked: FiestaGameId[] = []) =>
  list === "custom" && picked.filter((id) => id in GAME_INFO && !GAME_INFO[id].retired).length >= MIN_CUSTOM_GAMES;

/** Games a list can play (custom: the ones picked) */
export function gamesFor(list: FiestaList, kind?: "short" | "long", picked: FiestaGameId[] = []): FiestaGameId[] {
  const ids = kind === "short" ? SHORT_GAMES : kind === "long" ? LONG_GAMES : [...SHORT_GAMES, ...LONG_GAMES];
  if (list === "custom") return usableCustom(list, picked) ? ids.filter((id) => picked.includes(id)) : ids;
  if (list === "mezcla") return ids;
  return ids.filter((id) => GAME_INFO[id].teams.includes(list));
}

/** Games a party has: the number picked, or as many as its list */
export const partySize = (count: number, list: FiestaList, picked: FiestaGameId[] = []) =>
  count === ALL_GAMES ? gamesFor(list, undefined, picked).length : count;
