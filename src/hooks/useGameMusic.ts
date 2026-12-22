import { useEffect, useRef } from "react";

import playMusic from "../assets/sounds/music-play.mp3";
import lexioLayer from "../assets/sounds/music-lexio.mp3";
import superLayer from "../assets/sounds/music-super.mp3";
import { musicVolume } from "../constant/volume";
import useGameStore from "../store/useGameStore";
import { createLayeredLoop, isSoundOn } from "../utils/sound";

/** Levels (times musicVolume): quiet under the effects; MODO LEXIO
 *  raises the base a little and brings in its layer */
const BASE = 0.2;
const BASE_BOOST = 0.28;
const LAYER_BOOST = 0.42;
/** SÚPER LEXIO: a third layer on top (lead, snare rolls), all a bit louder */
const SUPER_BASE = 0.32;
const SUPER_LAYER = 0.46;

let loop: ReturnType<typeof createLayeredLoop> | null = null;
/** 0 nothing, 1 MODO LEXIO, 2 SÚPER LEXIO */
let boost = 0;

function applyLevels(fade: number) {
  if (!loop) return;
  const volume = musicVolume(useGameStore.getState().volume);
  loop.setLevel(0, volume * (boost === 2 ? SUPER_BASE : boost ? BASE_BOOST : BASE), fade);
  loop.setLevel(1, boost ? volume * LAYER_BOOST : 0, fade);
  loop.setLevel(2, boost === 2 ? volume * SUPER_LAYER : 0, fade);
}

/** MODO LEXIO on / off (2: SÚPER LEXIO): the music gets stronger while it lasts */
export function setMusicBoost(on: boolean | 0 | 1 | 2) {
  const level = on === true ? 1 : on === false ? 0 : on;
  if (boost === level) return;
  const up = level > boost;
  boost = level;
  // Comes in fast, leaves slowly
  applyLevels(up ? 0.2 : 1.2);
}

/**
 * Quiet music during the rounds and between them (lobby, BABEL's screens):
 * a lo-fi base and, in step with it, the layers MODO LEXIO and SÚPER LEXIO add. Only with
 * the sound on (never on the phones of a room).
 */
export default function useGameMusic(active: boolean) {
  const volume = useGameStore((s) => s.volume);
  const activeRef = useRef(active);
  activeRef.current = active;

  useEffect(() => {
    if (!active) return;
    if (!loop) loop = createLayeredLoop([playMusic, lexioLayer, superLayer]);
    const music = loop;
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
  }, [active]);

  useEffect(() => {
    if (!loop || !activeRef.current) return;
    applyLevels(0.2);
    if (!isSoundOn()) loop.pause();
    else if (!loop.playing) loop.play();
  }, [volume]);
}
