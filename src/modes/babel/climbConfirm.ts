/**
 * Ending a floor early (SUBIR / CONQUISTAR, or Enter on the empty field)
 * takes two taps: the first arms it for a moment (the button says "otra
 * vez"), the second climbs. Shared by the button and the Enter key.
 */
import { create } from "zustand";

const ARMED_MS = 2500;

const useClimbConfirm = create<{ armed: boolean }>(() => ({ armed: false }));
let timer: ReturnType<typeof setTimeout> | null = null;

const disarm = () => {
  if (timer) clearTimeout(timer);
  timer = null;
  useClimbConfirm.setState({ armed: false });
};

/** First call arms, a second one within a moment runs `climb` */
export function tryClimb(climb: () => void) {
  if (useClimbConfirm.getState().armed) {
    disarm();
    climb();
    return;
  }
  useClimbConfirm.setState({ armed: true });
  if (timer) clearTimeout(timer);
  timer = setTimeout(disarm, ARMED_MS);
}

/** Whether the next tap climbs (the button shows it) */
export const useClimbArmed = () => useClimbConfirm((s) => s.armed);

/** A new floor: nothing armed */
export const resetClimbConfirm = disarm;
