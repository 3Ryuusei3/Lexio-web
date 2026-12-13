import { create } from "zustand";

/**
 * The page's dots: drifting (default) or still. A setting of this device
 * ("MI USUARIO" > AJUSTES): a layer that moves forever makes the phone draw
 * every frame, so still saves battery. Shown as `html.still-bg` (index.scss).
 */
const KEY = "lexio-still-bg";

function readStill(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

function apply(still: boolean) {
  if (typeof document !== "undefined") document.documentElement.classList.toggle("still-bg", still);
}

export const useBackgroundMotion = create<{ still: boolean }>()(() => ({ still: readStill() }));

/** Before the first paint (main.tsx) */
export function applySavedBackgroundMotion() {
  apply(useBackgroundMotion.getState().still);
}

export function setBackgroundStill(still: boolean) {
  try {
    if (still) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {
    /* storage unavailable: this session only */
  }
  apply(still);
  useBackgroundMotion.setState({ still });
}
