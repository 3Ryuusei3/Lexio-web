import { useEffect, useRef } from "react";

import useGameStore from "../../store/useGameStore";
import { playSound } from "../../utils/sound";

/** Plays a sound once when the screen opens (floor passed, run lost…; none:
 *  something else plays it) */
export default function useBabelSound(src: string | null) {
  const volume = useGameStore((s) => s.volume);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    if (!src) return;
    if (!audioRef.current) {
      audioRef.current = new Audio(src);
      audioRef.current.volume = volume;
      playSound(audioRef.current);
    }
    const audio = audioRef.current;
    return () => {
      audio.pause();
      audio.currentTime = 0;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);
  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);
}
