/** 0 nothing, 1 MODO LEXIO, 2 SÚPER LEXIO */
export type MusicBoost = 0 | 1 | 2;

/** Under the effects (times musicVolume), and how much louder in each boost */
const UNDER = [0.33, 0.44, 0.53];
/** The level each layer comes in at: at about half, all in two levels later */
const START = [1, 3, 5, 8];
/** Layers a boost brings in whole, whatever the level */
const BOOSTED = [1, 3, 4];

/** Each layer's level (0–1) at a game level: the higher, the fuller */
export const layerGains = (mix: readonly number[], level: number, boost: MusicBoost = 0): number[] =>
  mix.map((gain, i) => {
    const part = i < BOOSTED[boost] ? 1 : level < START[i] ? 0 : Math.min(1, 0.55 + 0.225 * (level - START[i]));
    return gain * part * UNDER[boost];
  });

/** How much faster the tune goes each level (its pitch goes up with it: a
 *  semitone at about level 9), and the level it stops at */
const FASTER = 0.007;
const FASTEST_LEVEL = 15;
export const tuneRate = (level: number) => 1 + FASTER * (Math.min(Math.max(level, 1), FASTEST_LEVEL) - 1);

/** BABEL's last floor, the boss's (here too, so the music doesn't load the
 *  mode's code: a test checks it's the same) */
export const BOSS_FLOOR = 10;
/** With the boss the tune goes a semitone up, and that much faster */
export const towerRate = (floor: number) => (floor >= BOSS_FLOOR ? 2 ** (1 / 12) : 1);

/** FIESTA has no levels: its tune fills up along the party, whole for the
 *  last game */
export const partyLevel = (index: number, games: number) => (games > 1 ? 1 + (9 * index) / (games - 1) : 1);
