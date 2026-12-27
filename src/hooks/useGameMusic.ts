import { useEffect, useRef } from "react";

import asalto0 from "../assets/sounds/music-asalto-0.mp3";
import asalto1 from "../assets/sounds/music-asalto-1.mp3";
import asalto2 from "../assets/sounds/music-asalto-2.mp3";
import asalto3 from "../assets/sounds/music-asalto-3.mp3";
import doble0 from "../assets/sounds/music-doble-0.mp3";
import doble1 from "../assets/sounds/music-doble-1.mp3";
import doble2 from "../assets/sounds/music-doble-2.mp3";
import doble3 from "../assets/sounds/music-doble-3.mp3";
import pulso0 from "../assets/sounds/music-pulso-0.mp3";
import pulso1 from "../assets/sounds/music-pulso-1.mp3";
import pulso2 from "../assets/sounds/music-pulso-2.mp3";
import pulso3 from "../assets/sounds/music-pulso-3.mp3";
import salto0 from "../assets/sounds/music-salto-0.mp3";
import salto1 from "../assets/sounds/music-salto-1.mp3";
import salto2 from "../assets/sounds/music-salto-2.mp3";
import salto3 from "../assets/sounds/music-salto-3.mp3";
import verbena0 from "../assets/sounds/music-verbena-0.mp3";
import verbena1 from "../assets/sounds/music-verbena-1.mp3";
import verbena2 from "../assets/sounds/music-verbena-2.mp3";
import verbena3 from "../assets/sounds/music-verbena-3.mp3";
import { musicVolume } from "../constant/volume";
import { resolveMode, type GameModeId } from "../modes";
import useFiestaStore from "../store/useFiestaStore";
import useGameStore from "../store/useGameStore";
import useSprintStore from "../store/useSprintStore";
import { createLayeredLoop, isSoundOn } from "../utils/sound";
import { layerGains, partyLevel, towerRate, tuneRate, type MusicBoost } from "./musicLayers";

/** A tune per mode (chosen by the user): the home's with more rhythm, and
 *  ASALTO, BABEL's, and VERBENA, FIESTA's, themes of their own.
 *  Four layers in step: the base, and those the levels bring in. `mix`: each
 *  one's level when it is all in */
const TUNES = {
  asalto: { layers: [asalto0, asalto1, asalto2, asalto3], mix: [0.62, 0.4, 0.46, 0.36] },
  doble: { layers: [doble0, doble1, doble2, doble3], mix: [0.6, 0.55, 0.36, 0.25] },
  pulso: { layers: [pulso0, pulso1, pulso2, pulso3], mix: [0.62, 0.34, 0.44, 0.3] },
  salto: { layers: [salto0, salto1, salto2, salto3], mix: [0.62, 0.4, 0.42, 0.32] },
  verbena: { layers: [verbena0, verbena1, verbena2, verbena3], mix: [0.62, 0.38, 0.42, 0.3] },
};
type Tune = keyof typeof TUNES;
/** Every tune that can play with no connection (FIESTA is always a room) */
export const OFFLINE_TUNES = Object.entries(TUNES)
  .filter(([name]) => name !== "verbena")
  .flatMap(([, tune]) => tune.layers);
const TUNE_OF: Partial<Record<GameModeId, Tune>> = {
  arcade: "pulso",
  infinite: "salto",
  daily: "salto",
  babel: "asalto",
  fiesta: "verbena",
  sprint: "doble",
};
/** The daily challenge is one round, and a screen that only watches a VERSUS
 *  has no level of its own: about half of the tune */
const NO_LEVEL = 5;

let tune: Tune | null = null;
let loop: ReturnType<typeof createLayeredLoop> | null = null;
let level = 1;
let boost: MusicBoost = 0;

/** The tune's loop. Only one is kept: the last mode's lets its memory go */
function loopOf(next: Tune) {
  if (!loop || tune !== next) {
    loop?.dispose();
    loop = createLayeredLoop(TUNES[next].layers);
    tune = next;
  }
  return loop;
}

function applyLevels(fade: number) {
  if (!loop || !tune) return;
  const volume = musicVolume(useGameStore.getState().volume);
  layerGains(TUNES[tune].mix, level, boost).forEach((gain, i) => loop!.setLevel(i, volume * gain, fade));
  // SPRINT's goes a little faster each level; BABEL's, a semitone up with the boss
  loop.setRate(tune === "doble" ? tuneRate(level) : tune === "asalto" ? towerRate(level) : 1);
}

/** MODO LEXIO on / off (2: SÚPER LEXIO): the music gets stronger while it lasts */
export function setMusicBoost(on: boolean | MusicBoost) {
  const next = on === true ? 1 : on === false ? 0 : on;
  if (boost === next) return;
  const up = next > boost;
  boost = next;
  // Comes in fast, leaves slowly
  applyLevels(up ? 0.2 : 1.2);
}

/** The level the music goes by */
function useMusicLevel(mode: GameModeId) {
  const gameLevel = useGameStore((s) => s.level);
  // (it already grows while the next level is announced)
  const sprintLevel = useSprintStore((s) => (s.lane ? s.lane.level + (s.lane.phase === "breather" ? 1 : 0) : NO_LEVEL));
  const partyNow = useFiestaStore((s) => partyLevel(s.index, s.plan.length));
  if (mode === "fiesta") return partyNow;
  return mode === "sprint" ? sprintLevel : mode === "daily" ? NO_LEVEL : gameLevel;
}

/**
 * Quiet music during the rounds and between them (lobby, BABEL's screens):
 * the mode's tune, with more layers the higher the level, and stronger in
 * MODO LEXIO and SÚPER LEXIO. Only with the sound on (never on the phones of
 * a room).
 */
export default function useGameMusic(active: boolean) {
  const volume = useGameStore((s) => s.volume);
  const gameMode = useGameStore((s) => s.gameMode);
  const difficulty = useGameStore((s) => s.gameDifficulty);
  const mode = resolveMode(gameMode, difficulty).id;
  const wanted = TUNE_OF[mode] ?? "pulso";
  const levelNow = useMusicLevel(mode);
  const activeRef = useRef(active);
  activeRef.current = active;

  // (before the one that starts it: it starts at its level)
  useEffect(() => {
    if (level === levelNow) return;
    level = levelNow;
    if (activeRef.current) applyLevels(1.5);
  }, [levelNow]);

  useEffect(() => {
    if (!active) return;
    const music = loopOf(wanted);
    applyLevels(0);
    if (isSoundOn()) music.play();
    const onVisibility = () => {
      if (document.visibilityState === "hidden") music.pause();
      else if (isSoundOn()) music.play();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      music.pause();
    };
  }, [active, wanted]);

  useEffect(() => {
    if (!loop || !activeRef.current) return;
    applyLevels(0.2);
    if (!isSoundOn()) loop.pause();
    else if (!loop.playing) loop.play();
  }, [volume]);
}
