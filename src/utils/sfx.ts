import { isSoundOn, playUrl, preloadSound } from "./sound";

import hit from "../assets/sounds/hit.mp3";
import shuffle from "../assets/sounds/shuffle.mp3";
import countdown from "../assets/sounds/countdown.mp3";
import goal from "../assets/sounds/goal.mp3";
import reveal from "../assets/sounds/reveal.mp3";
import end from "../assets/sounds/end.mp3";
import win from "../assets/sounds/win.mp3";
import gameover from "../assets/sounds/gameover.mp3";
import tickSoft from "../assets/sounds/tick-soft.mp3";
import wrong from "../assets/sounds/wrong.mp3";
import repeat from "../assets/sounds/repeat.mp3";
import streak from "../assets/sounds/streak.mp3";
import era from "../assets/sounds/era.mp3";
import modeArcade from "../assets/sounds/mode-arcade.mp3";
import modeClassic from "../assets/sounds/mode-classic.mp3";
import modeDaily from "../assets/sounds/mode-daily.mp3";
import modeBabel from "../assets/sounds/mode-babel.mp3";
import modeFiesta from "../assets/sounds/mode-fiesta.mp3";
import climb from "../assets/sounds/climb.mp3";
import card from "../assets/sounds/card.mp3";
import coin from "../assets/sounds/coin.mp3";
import buy from "../assets/sounds/buy.mp3";
import elite from "../assets/sounds/elite.mp3";
import eliteWin from "../assets/sounds/elite-win.mp3";
import bossIntro from "../assets/sounds/boss-intro.mp3";
import bossHit from "../assets/sounds/boss-hit.mp3";
import bossPhase from "../assets/sounds/boss-phase.mp3";
import bossDown from "../assets/sounds/boss-down.mp3";
import join from "../assets/sounds/join.mp3";
import roulette from "../assets/sounds/roulette.mp3";
import rouletteStop from "../assets/sounds/roulette-stop.mp3";
import go from "../assets/sounds/go.mp3";
import right from "../assets/sounds/right.mp3";
import miss from "../assets/sounds/miss.mp3";
import lifeLost from "../assets/sounds/life-lost.mp3";
import speedUp from "../assets/sounds/speed-up.mp3";
import tick from "../assets/sounds/tick.mp3";
import boom from "../assets/sounds/boom.mp3";
import points from "../assets/sounds/points.mp3";
import podium from "../assets/sounds/podium.mp3";
import pick from "../assets/sounds/pick.mp3";
import howto from "../assets/sounds/howto.mp3";
import step from "../assets/sounds/step.mp3";
import howtoDone from "../assets/sounds/howto-done.mp3";
import tally from "../assets/sounds/tally.mp3";
import tallyTotal from "../assets/sounds/tally-total.mp3";
import superLexio from "../assets/sounds/super-lexio.mp3";
import sign from "../assets/sounds/sign.mp3";
import goldHints from "../assets/sounds/gold-hints.mp3";
import storey from "../assets/sounds/storey.mp3";
import floorWon from "../assets/sounds/floor-won.mp3";
import arrive from "../assets/sounds/arrive.mp3";
import awning from "../assets/sounds/awning.mp3";
import curtain from "../assets/sounds/curtain.mp3";
import door from "../assets/sounds/door.mp3";
import minion from "../assets/sounds/minion.mp3";
import hammer from "../assets/sounds/hammer.mp3";
import chest from "../assets/sounds/chest.mp3";
import levelFill from "../assets/sounds/level-fill.mp3";
import mapWalk from "../assets/sounds/map-walk.mp3";
import vortex from "../assets/sounds/vortex.mp3";
import eraCross from "../assets/sounds/era-cross.mp3";

/**
 * Every sound of the game (made with scripts/sounds: synth.cjs makes them,
 * render.cjs writes the mp3 files). Play them with sfx("name").
 */
export const SFX = {
  hit, shuffle, countdown, goal, reveal, end, win, gameover, tickSoft,
  wrong, repeat, streak, era,
  modeArcade, modeClassic, modeDaily, modeBabel, modeFiesta,
  climb, card, coin, buy, elite, eliteWin, bossIntro, bossHit, bossPhase, bossDown,
  join, roulette, rouletteStop, go, right, miss, lifeLost, speedUp, tick, boom, points, podium,
  pick, howto, step, howtoDone, tally, tallyTotal, superLexio, sign, goldHints,
  storey, floorWon, arrive, awning, curtain, door, minion, hammer, chest, levelFill, mapWalk, vortex, eraCross,
} as const;

export type SfxName = keyof typeof SFX;

/** Plays a sound (only with the sound on; never on the phones of a room) */
export function sfx(name: SfxName, opts?: { volume?: number; rate?: number }) {
  playUrl(SFX[name], opts);
}

/** Sounds in step with an animation: each at its time (ms) from now. Cancel
 *  the ones still to come with the result */
export function sfxAt(...cues: [ms: number, name: SfxName, opts?: { volume?: number; rate?: number }][]) {
  const ids = cues.map(([ms, name, opts]) => setTimeout(() => sfx(name, opts), ms));
  return () => ids.forEach(clearTimeout);
}

/** Decodes sounds in advance so they play at once the first time */
export function preloadSfx(...names: SfxName[]) {
  names.forEach((n) => preloadSound(SFX[n]));
}

/*
 * The whole board found: the "perfect" fanfare (win) plays right then, not
 * when the next screen opens (the last word's animation comes first). That
 * screen, if it opens just after, doesn't play it again.
 */
let perfectAt = 0;

/** Plays the fanfare for a board found whole */
export function playPerfect() {
  perfectAt = Date.now();
  noteWin();
  sfx("win");
}

/*
 * The fanfare's loud part lasts about 1.5 s: what counts the round's points
 * waits for it to pass instead of sounding on top of it.
 */
const WIN_LOUD_MS = 1500;
let winAt = 0;

/** The fanfare (win) has just started (played elsewhere than playPerfect) */
export function noteWin() {
  // Sound off: nothing to wait for
  if (isSoundOn()) winAt = Date.now();
}

/** Milliseconds until the fanfare's loud part is over (0: quiet now) */
export const msUntilQuiet = () => Math.max(0, winAt + WIN_LOUD_MS - Date.now());

/** The fanfare has just played (the screen that follows stays quiet) */
export const perfectJustPlayed = () => Date.now() - perfectAt < 5000;
