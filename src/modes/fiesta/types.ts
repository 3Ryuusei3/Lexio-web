/**
 * FIESTA: a party mode for rooms with a main screen (Jackbox style) made of
 * short WarioWare-like games (several quick rounds) and longer ones (60–120 s).
 *
 * Everything here is plain data: the host's state is sent to every phone
 * (see ./room), so it must stay serializable.
 */

/** Which games are played and how they score (custom: the games the host
 *  picked, each scoring its own way, like mezcla) */
export type FiestaList = "juntos" | "todos" | "mezcla" | "custom";
/** A custom list needs at least this many games */
export const MIN_CUSTOM_GAMES = 3;
/** How many games the party has (short and long, mixed) */
export type FiestaCount = 0 | 5 | 10 | 15 | 20;
/** Every game of the list once, none twice */
export const ALL_GAMES = 0;
export const FIESTA_COUNTS: FiestaCount[] = [5, 10, 15, 20, ALL_GAMES];
/** Who says which game comes next: the roulette, or by hand, on a grid
 *  with every game (the main screen or the player with the remote) */
export type FiestaChoose = "reel" | "hand";
export const FIESTA_CHOOSES: FiestaChoose[] = ["reel", "hand"];
/** How one game is played: as a team (everyone gets its bonus), or each for themselves */
export type FiestaTeam = "juntos" | "todos";

export type FiestaGameId =
  // Short (several quick rounds)
  | "existe"
  | "intrusa"
  | "desorden"
  | "rellena"
  | "sinLaE"
  | "correcta"
  // Long (60–120 s)
  | "memoriza"
  | "enOrden"
  | "bailan"
  | "patata"
  | "masLarga"
  | "tictac"
  | "mentira"
  | "compartir"
  | "pesca"
  | "ahorcado"
  | "escalera"
  | "lexidle"
  | "parejas"
  | "farol"
  | "derrumbe"
  | "falso"
  | "sopa"
  | "gritos"
  | "diez"
  // Short (added later)
  | "destapa"
  | "unica"
  | "telepatia"
  | "cuenta"
  | "abecedario";

/** TIC TAC: each order. Here and not with its game: the sounds' hook, which
 *  loads with the app, needs it, and it brought FIESTA's games along */
export const TICTAC_ORDER_MS = 16000;

export type FiestaPhase =
  | "idle"
  /** Before every game: a slot machine picks it */
  | "roulette"
  /** First time a game shows up: its rules (until everyone is ready) */
  | "explain"
  /** The command, slammed on the screen before each game */
  | "order"
  | "play"
  /** A few seconds of reactions after each game (or round) */
  | "result"
  /** After each game: its points, player by player (or the group's, BABEL style) */
  | "score"
  | "podium";

/** From a game's rules to its last answer (the roulette and the points are
 *  between games) */
export const IN_A_GAME: FiestaPhase[] = ["explain", "order", "play", "result"];

export interface FiestaPlayer {
  id: number;
  name: string;
  /** Their account, if any: its icon instead of the coloured initial */
  userId?: string | null;
}

/** What one player did in a game, as the host judged it */
export interface PlayerOutcome {
  /** true: right, false: wrong, null: didn't answer */
  ok: boolean | null;
  /** Points the game gives (todos), before the bonuses (see ./scoring);
   *  after scoring, the total won */
  points: number;
  /** 0–1: how early it was done (speed bonus). Left out: from the answer's
   *  time, in games that reward speed */
  speed?: number;
  /** Shown under the player on the result screen ("CASA", "7"…) */
  label?: string;
  /** The numbers of a label that is a text ("fiesta.…") */
  labelVars?: Record<string, number>;
  /** Filled by the host's scoring: where the points came from */
  parts?: ScoreParts;
  /** How much they got right (words, fish…); left out: 1 if right */
  hits?: number;
  /** How many times they got it wrong; left out: 1 if wrong */
  misses?: number;
  /** When they first got something right (ms in the round) */
  ms?: number;
}

/** A player's points in a round, piece by piece (the result screen shows
 *  the bonuses as chips, BABEL style) */
export interface ScoreParts {
  base: number;
  /** For answering early */
  speed: number;
  /** Right answers in a row: ×1.1 … ×1.5 */
  streak: number;
  /** Final round ×1.5, last game ×2 */
  round: number;
  /** Far behind the leader: a little extra */
  comeback: number;
  total: number;
}

export interface GameResult {
  team: FiestaTeam;
  /** juntos: the team made it */
  teamOk: boolean;
  /** juntos, one-round games: how far the team got to its goal (0–1); half
   *  way still gives half the team's bonus */
  progress?: number;
  players: Record<number, PlayerOutcome>;
  /** What the TV reveals ("¡EXISTE!", the intruder…), already in i18n keys
   *  or plain words from the board */
  revealKey: string;
  revealWord?: string;
  /** How the reveal reads: good news (green) or bad (red) */
  revealTone?: "good" | "bad";
  /** A sign over the result ("¡SE ACABARON LAS LETRAS!"), an i18n key */
  endKey?: string;
}

/** How a team game went: made it, half way, or not */
export type TeamLevel = "full" | "half" | "none";

/** One game's numbers per player */
export type PerPlayer = Record<number, number>;

/** A twist some games get at random (never the first nor the last game):
 *  doble ×2 points, expres less time, rayo double speed bonus, fuego a
 *  streak that grows faster, remontada a bigger push for whoever is behind */
export type FiestaMod = "doble" | "expres" | "rayo" | "fuego" | "remontada";

/** Reactions a phone can send to the TV (by index) */
/** (they travel by index: new ones always at the end) */
export const REACTIONS = ["😂", "🔥", "😱", "👏", "😭", "❤️", "🎉"] as const;

/** A reaction floating on the TV */
export interface FiestaReaction {
  /** Grows with each one (the TV shows the new ones) */
  n: number;
  from: number;
  /** Index in REACTIONS */
  e: number;
}

/** A game already played, for the summary at the end */
export interface PlayedGame {
  game: FiestaGameId;
  team: FiestaTeam;
  rounds: number;
  /** Rounds the team made it (juntos) / rounds with someone right (todos) */
  roundsOk: number;
  /** juntos: how it went, and the bonus each player got for it */
  level?: TeamLevel;
  bonus: number;
  /** Points each one won in it (the team's bonus included) */
  points: PerPlayer;
  /** Who helped most, who was quickest, who missed most */
  hits: PerPlayer;
  misses: PerPlayer;
  fastMs: PerPlayer;
  /** The group's points piece by piece (everyone's, added up) */
  parts: { base: number; speed: number; extra: number };
  /** Who scored most in it */
  best: { id: number; points: number } | null;
  /** Its twist, if it had one */
  mod?: FiestaMod | null;
}

/** An answer as the host keeps it */
export interface Answer {
  value: unknown;
  /** ms since the game started (the first right answer gets a bonus) */
  ms: number;
}

/** Messages the phones send to the host */
export type FiestaAction =
  | { type: "answer"; value: unknown }
  | { type: "ready" }
  /** The picker stops the reel (or, last in points, picks one of its two
   *  games); by hand, the player with the remote marks the next game */
  | { type: "stopRoulette"; game?: FiestaGameId }
  /** An emoji for the TV (index in REACTIONS) */
  | { type: "react"; emoji: number }
  /** The player with the remote: «continue», like the main screen's button */
  | { type: "advance" }
  /** The player with the remote: a practice round, from the rules */
  | { type: "practice" }
  /** The player with the remote: cut the practice round, back to the rules */
  | { type: "stopPractice" }
  /** The player with the remote: another game instead of this one, from its
   *  rules (an older main screen ignores it) */
  | { type: "changeGame" }
  /** The player with the remote hands it to someone else */
  | { type: "passCaptain"; to: number }
  | FiestaControl;

/** How the party goes, from its options (the main screen, or the player with
 *  the remote; an older main screen ignores them) */
export type FiestaControl =
  /** From now on, the roulette or by hand */
  | { type: "setChoose"; choose: FiestaChoose }
  /** Go on without someone who lost the connection (they're back by
   *  themselves when it is) */
  | { type: "bench"; id: number }
  /** From a game's points: the same one again */
  | { type: "replay" }
  /** Straight to the podium, with what has been played */
  | { type: "endParty"; save: boolean };
