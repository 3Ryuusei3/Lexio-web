import { useEffect, useRef } from 'react';

import backgroundMusic from '../assets/sounds/background.mp3';
import { musicVolume } from '../constant/volume';
import { createLoop, isSoundOn, preloadSound } from '../utils/sound';

/**
 * Background music of the start screen and the room's waiting room (it
 * changes to the game's music at the countdown). Mounted once (GamePage) and
 * only played while `active`. Browsers only let it start after a
 * tap/click, so it waits for the first one. Turning the sound off pauses it
 * right away (iOS ignores the volume, so it has to stop, not go quiet);
 * turning it on again resumes it. It loops through Web Audio, with no gap
 * between the end and the start (an <audio loop> leaves a short silence).
 */
const useBackgroundAudio = (volume: number = 0.5, active = true) => {
  const loopRef = useRef<ReturnType<typeof createLoop> | null>(null);
  // A tap/click already happened (the browser allows playing)
  const unlockedRef = useRef(false);
  const activeRef = useRef(active);
  activeRef.current = active;

  useEffect(() => {
    // Not downloaded until it can play (the first tap): many never hear it
    // (sound off)
    const loop = createLoop(backgroundMusic);
    loopRef.current = loop;

    const unlock = () => {
      unlockedRef.current = true;
      document.removeEventListener('click', unlock);
      setTimeout(() => {
        if (activeRef.current && isSoundOn()) loop.play();
      });
    };
    document.addEventListener('click', unlock);
    // The press comes before the click: start decoding then, so the loop is
    // often ready by the time it plays (no <audio> stand-in at all)
    const warm = () => {
      document.removeEventListener('pointerdown', warm, true);
      preloadSound(backgroundMusic);
    };
    document.addEventListener('pointerdown', warm, true);

    // Phone locked / app in the background: stop the music (with the iOS
    // "playback" session it would keep playing and draining the battery)
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') loop.pause();
      else if (unlockedRef.current && activeRef.current && isSoundOn()) loop.play();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      document.removeEventListener('click', unlock);
      document.removeEventListener('pointerdown', warm, true);
      document.removeEventListener('visibilitychange', onVisibility);
      loop.pause();
      loopRef.current = null;
    };
  }, []);

  useEffect(() => {
    const loop = loopRef.current;
    if (!loop) return;
    loop.setVolume(musicVolume(volume));
    if (volume <= 0 || !active || !isSoundOn()) {
      loop.pause();
    } else if (unlockedRef.current && !loop.playing) {
      loop.play();
    }
  }, [volume, active]);
};

export default useBackgroundAudio;
