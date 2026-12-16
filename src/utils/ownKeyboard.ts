import { create } from "zustand";

import { isMobileUserAgent } from "./mobileUserAgent";

/**
 * Which keyboard the game uses on a phone: LEXIO's own (drawn in the page,
 * fixed height, no device keyboard) or the device's. A setting of this
 * device ("MI USUARIO" > AJUSTES). Only phones (the user agent says so)
 * have it for now; tablets that present themselves as a computer (iPad)
 * keep the device keyboard until it is tried there.
 */
export type KeyboardChoice = "lexio" | "device";

const KEY = "lexio-keyboard";

function readChoice(): KeyboardChoice {
  try {
    return localStorage.getItem(KEY) === "device" ? "device" : "lexio";
  } catch {
    return "lexio";
  }
}

export const useKeyboardChoice = create<{ choice: KeyboardChoice }>()(() => ({ choice: readChoice() }));

export function setKeyboardChoice(choice: KeyboardChoice) {
  try {
    if (choice === "device") localStorage.setItem(KEY, "device");
    else localStorage.removeItem(KEY);
  } catch {
    /* storage unavailable: this session only */
  }
  useKeyboardChoice.setState({ choice });
}

/** This device can pick (a phone) */
export const canChooseKeyboard = () => typeof navigator !== "undefined" && isMobileUserAgent();

/** LEXIO's keyboard is on (outside React: the start tap's keyboard trick) */
export const ownKeyboardOn = () => canChooseKeyboard() && useKeyboardChoice.getState().choice === "lexio";

/** LEXIO's keyboard is on */
export function useOwnKeyboard(): boolean {
  const choice = useKeyboardChoice((s) => s.choice);
  return canChooseKeyboard() && choice === "lexio";
}
