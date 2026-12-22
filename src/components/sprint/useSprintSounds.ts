import { useEffect, useRef } from "react";

import endSound from "../../assets/sounds/end.mp3";
import useGameStore from "../../store/useGameStore";
import { playSoundFrom, preloadSound, stopSound } from "../../utils/sound";
import { preloadSfx, sfx } from "../../utils/sfx";

/** end.mp3's last hit comes this far into it: it lands on the 0 */
const END_SOUND_MS = 3000;

/** The clock's last seconds: a soft tick each, then the end's sound. It
 *  stops with the clock (a level passed) */
export default function useSprintSounds(leftMs: number, running: boolean) {
  const volume = useGameStore((s) => s.volume);
  const silent = useGameStore((s) => s.players === "multi" && s.role === "player");
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    preloadSound(endSound);
    preloadSfx("tickSoft", "wrong", "repeat", "goal", "sign");
    audio.current = new Audio(endSound);
    return () => stopSound(audio.current);
  }, []);
  useEffect(() => {
    if (audio.current) audio.current.volume = silent ? 0 : volume;
  }, [volume, silent]);

  const second = Math.ceil(leftMs / 1000);
  const leftRef = useRef(leftMs);
  leftRef.current = leftMs;
  const playing = useRef(false);
  useEffect(() => {
    if (silent) return;
    // (at 0 the hit and its tail play out)
    if (second <= 0) return;
    if (!running || second > 3) {
      if (playing.current) stopSound(audio.current);
      playing.current = false;
      if (running && second <= 10) {
        const step = 10 - second;
        sfx("tickSoft", { volume: 0.3 + step * 0.1, rate: 0.85 + step * 0.035 });
      }
      return;
    }
    if (playing.current) return;
    playing.current = true;
    playSoundFrom(audio.current, Math.max(0, END_SOUND_MS - leftRef.current) / 1000);
  }, [second, running, silent]);
}
