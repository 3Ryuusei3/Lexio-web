import { useEffect, useRef } from "react";

import playMusic from "../assets/sounds/music-play.mp3";
import lexioLayer from "../assets/sounds/music-lexio.mp3";
import useGameStore from "../store/useGameStore";
import { createLayeredLoop, isSoundOn } from "../utils/sound";

/** Levels (times the game's volume): quiet under the effects; MODO LEXIO
 *  raises the base a little and brings in its layer */
const BASE = 0.2;
const BASE_BOOST = 0.28;
const LAYER_BOOST = 0.42;

let loop: ReturnType<typeof createLayeredLoop> | null = null;
let boost = false;

function applyLevels(fade: number) {
  if (!loop) return;
  const volume = useGameStore.getState().volume;
  loop.setLevel(0, volume * (boost ? BASE_BOOST : BASE), fade);
  loop.setLevel(1, boost ? volume * LAYER_BOOST : 0, fade);
}

/** MODO LEXIO on / off: the music gets stronger while it lasts */
export function setMusicBoost(on: boolean) {
  if (boost === on) return;
  boost = on;
  // Comes in fast, leaves slowly
  applyLevels(on ? 0.25 : 1.2);
}

/**
 * Quiet music during the rounds and between them (lobby, BABEL's screens):
 * a lo-fi base and, in step with it, the layer MODO LEXIO adds. Only with
 * the sound on (never on the phones of a room).
 */
export default function useGameMusic(active: boolean) {
  const volume = useGameStore((s) => s.volume);
  const activeRef = useRef(active);
  activeRef.current = active;

  useEffect(() => {
    if (!active) return;
    if (!loop) loop = createLayeredLoop([playMusic, lexioLayer]);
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
