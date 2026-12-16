import type { TouchEvent } from "react";
import { isMobileUserAgent } from "./mobileUserAgent";
import { isInstalledPwa } from "./pwa";
import { ownKeyboardOn } from "./ownKeyboard";
import useGameStore from "../store/useGameStore";

/**
 * The keyboard opens by itself when a round starts only in the installed app.
 * In a browser tab (Safari above all) the viewport shrinks while it opens and
 * the screen laid out squeezed: there the player taps the input (or the
 * "TOCA AQUÍ PARA ESCRIBIR" space) to open it.
 */
export const autoKeyboard = () => isInstalledPwa();

/**
 * iOS only opens the keyboard when an input is focused during a user tap,
 * so the word input can't open it by itself when the round starts.
 *
 * Trick: on the tap that starts the game ("Empezar partida", "Jugar al
 * nivel X") we focus this hidden input, which opens the keyboard. When the
 * game screen mounts, the word input takes the focus (moving focus between
 * inputs while the keyboard is open is allowed) and the keyboard stays.
 * Android doesn't need it but it's harmless there.
 */
let proxy: HTMLInputElement | null = null;
/** The hidden input was focused inside a tap (iOS: the keyboard is up) */
let byTap = false;

/** Called inside a tap (a click handler): the keyboard comes up. `tap`
 *  false: no tap behind it (Android may open it; iOS won't) */
export function primeMobileKeyboard(tap: unknown = true) {
  if (
    typeof document === "undefined" ||
    !isMobileUserAgent() ||
    !autoKeyboard() ||
    // Solo with LEXIO's keyboard: the device's stays down
    (ownKeyboardOn() && useGameStore.getState().players === "single")
  )
    return;
  if (!proxy) {
    proxy = document.createElement("input");
    proxy.type = "text";
    proxy.tabIndex = -1;
    proxy.autocomplete = "off";
    proxy.setAttribute("aria-hidden", "true");
    // 16px: iOS zooms into inputs with a smaller font
    Object.assign(proxy.style, {
      position: "fixed",
      top: "0",
      left: "0",
      width: "1px",
      height: "1px",
      opacity: "0",
      fontSize: "16px",
      border: "0",
      padding: "0",
      pointerEvents: "none",
    });
    document.body.appendChild(proxy);
    proxy.addEventListener("blur", () => {
      byTap = false;
    });
  }
  // (focused already without a tap, the keyboard didn't come up: a focus
  // on what has it does nothing, so it's taken again)
  if (document.activeElement === proxy) proxy.blur();
  proxy.focus({ preventScroll: true });
  byTap = tap !== false;
}

/** The keyboard is ready for the round: this phone's own tap opened it */
export const keyboardPrimedByTap = () => byTap && !!proxy && document.activeElement === proxy;

/** The hidden input still holds the keyboard (or nothing has the focus):
 *  the word input may take it over */
export const keyboardFree = () => {
  if (typeof document === "undefined") return false;
  const el = document.activeElement;
  return !el || el === document.body || (!!proxy && el === proxy);
};

/** The keyboard kept up by the hidden input goes down (nothing to type) */
export function releaseMobileKeyboard() {
  if (proxy && document.activeElement === proxy) proxy.blur();
}

/** No tap to start from (a room's round started by someone else): Android
 *  may open the keyboard anyway; iOS waits for a tap on the countdown */
export function primeKeyboardWithoutTap() {
  const el = document.activeElement;
  if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA")) return;
  primeMobileKeyboard(false);
}

/**
 * onTouchEnd for the word inputs on phones. Tapping an input that isn't
 * focused (e.g. after tapping outside it, which closes the keyboard) makes
 * iOS scroll the page to "show" the input, shifting the whole game up.
 * Instead we focus it ourselves without scrolling; still inside the tap, so
 * the keyboard opens all the same.
 */
export function focusInputWithoutScroll(e: TouchEvent<HTMLInputElement>) {
  const input = e.currentTarget;
  if (input.disabled || document.activeElement === input) return;
  e.preventDefault();
  input.focus({ preventScroll: true });
}
