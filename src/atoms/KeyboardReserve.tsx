import { useEffect } from "react";
import { useTranslation } from "react-i18next";

import { isInstalledPwa } from "../utils/pwa";
import useRootClass from "../hooks/useRootClass";
import { desktopSiteZoom, isMobileUserAgent } from "../utils/mobileUserAgent";

const STORAGE_KEY = "wos:keyboard-height";
/** Smaller than this is not a keyboard (e.g. the browser toolbar changing) */
const MIN_KEYBOARD_PX = 150;

/** A keyboard that comes up on the screen: phones and tablets (iPads say
 *  they are a Mac, but have a touch screen) */
const touchKeyboard =
  isMobileUserAgent() ||
  (typeof navigator !== "undefined" && navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));

/**
 * The screen's height with the keyboard closed, followed from the moment the
 * app loads (module scope). A game can start with the keyboard already
 * opening (the start tap focuses the input), so measuring only when the game
 * screen mounts could take the short height (keyboard open) as the full one:
 * the board then got squeezed between the input and the keyboard's space
 * until the keyboard was closed once.
 */
const full = { width: window.innerWidth, height: window.innerHeight };
function trackFullHeight() {
  if (Math.abs(window.innerWidth - full.width) > 40) {
    // Rotated (or a new window size): start again
    full.width = window.innerWidth;
    full.height = window.innerHeight;
  } else if (!isTyping()) {
    // Only with no field focused (a keyboard can't be open): its height
    full.height = Math.max(full.height, window.innerHeight);
  }
}
function isTyping() {
  const el = document.activeElement;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA");
}
window.addEventListener("resize", trackFullHeight);

/**
 * After the game screen goes (a level ends, the lobby comes in) the keyboard
 * is still closing, and iOS moves the page while it does: with nobody putting
 * it back, the next screen came in scrolled, its header far up off the top.
 * For a moment after, the page is put back at the top whenever it moves; a
 * touch of the player's own ends it (their scroll is theirs).
 */
const SETTLE_MS = 1200;
function settleScrollAfterKeyboard() {
  const vv = window.visualViewport;
  const timers: number[] = [];
  const reset = () => {
    if (window.scrollY !== 0 || window.scrollX !== 0) window.scrollTo(0, 0);
  };
  const stop = () => {
    timers.forEach((id) => window.clearTimeout(id));
    window.removeEventListener("scroll", reset);
    vv?.removeEventListener("resize", reset);
    vv?.removeEventListener("scroll", reset);
    window.removeEventListener("touchstart", stop, true);
  };
  reset();
  requestAnimationFrame(reset);
  for (const ms of [100, 250, 400, 600, 900]) timers.push(window.setTimeout(reset, ms));
  timers.push(window.setTimeout(stop, SETTLE_MS));
  window.addEventListener("scroll", reset, { passive: true });
  vv?.addEventListener("resize", reset);
  vv?.addEventListener("scroll", reset);
  window.addEventListener("touchstart", stop, { capture: true, passive: true });
}

function applyHeight(px: number) {
  document.documentElement.style.setProperty("--kb-height", `${px}px`);
}

/**
 * Remembers how tall the device keyboard is (measured with visualViewport
 * when it opens) and exposes it as --kb-height. Until the first measurement
 * the CSS falls back to an estimate; after that it is stable across games.
 * Also undoes any page shift iOS makes when an input gets focus.
 */
function useKeyboardHeight() {
  useEffect(() => {
    // A computer in a narrow window: no keyboard on the screen, and the
    // window may get shorter at any time (the height kept below would leave
    // the input out of it)
    if (!touchKeyboard) return;
    // (kept as on the phone's own screen: with the browser's "desktop site"
    // the page's px are smaller, see desktopSiteZoom)
    const zoom = desktopSiteZoom();
    const saved = Number(localStorage.getItem(STORAGE_KEY)) * zoom;
    if (saved > 0) applyHeight(Math.round(saved));

    // The screen's full height, with the keyboard closed. In a browser tab
    // (not the installed app) the viewport itself can shrink while the
    // keyboard is open, and 100dvh with it: the screen then keeps this
    // height (--app-height) and the keyboard is measured against it, so the
    // board fills exactly what's left above the keyboard
    const root = document.documentElement;
    const inBrowser = !isInstalledPwa();
    root.classList.toggle("in-browser", inBrowser);
    let appWidth = full.width;
    let appHeight = full.height;
    const applyAppHeight = () => {
      if (inBrowser) root.style.setProperty("--app-height", `${appHeight}px`);
    };
    applyAppHeight();
    const onWindowResize = () => {
      trackFullHeight();
      // Rotated (or a new window size): start again; otherwise only grow
      if (Math.abs(window.innerWidth - appWidth) > 40) {
        appWidth = window.innerWidth;
        appHeight = full.height;
      } else {
        appHeight = Math.max(appHeight, full.height);
      }
      applyAppHeight();
    };
    window.addEventListener("resize", onWindowResize);

    // iOS shifts the page while the keyboard animates in/out, so one reset
    // isn't enough: repeat it until the animation is over
    const resetScroll = () => {
      if (window.scrollY !== 0 || window.scrollX !== 0) window.scrollTo(0, 0);
    };
    const timers: number[] = [];
    const keepInPlace = () => {
      resetScroll();
      requestAnimationFrame(resetScroll);
      for (const ms of [100, 300, 600]) {
        timers.push(window.setTimeout(resetScroll, ms));
      }
    };
    const onFocusIn = () => {
      keepInPlace();
      for (const ms of [300, 700]) timers.push(window.setTimeout(measure, ms));
    };
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", keepInPlace);
    // The page itself never scrolls on this screen (lists scroll inside)
    window.addEventListener("scroll", resetScroll, { passive: true });

    const vv = window.visualViewport;
    const measure = () => {
      if (!vv) return;
      // The keyboard covers the screen from the bottom
      onWindowResize();
      const height = Math.round(appHeight - vv.height);
      if (height < MIN_KEYBOARD_PX) return;
      const current = Number(localStorage.getItem(STORAGE_KEY)) * zoom;
      if (Math.abs(height - current) < 8) return;
      localStorage.setItem(STORAGE_KEY, String(Math.round(height / zoom)));
      applyHeight(height);
    };
    // iOS may report the size mid-animation (a keyboard only partly open):
    // measure again once the animation is over, or the reserved space stays
    // too short and the board lays out under the keyboard
    const onResize = () => {
      keepInPlace();
      measure();
      for (const ms of [250, 500, 900]) {
        timers.push(window.setTimeout(measure, ms));
      }
    };
    vv?.addEventListener("resize", onResize);
    vv?.addEventListener("scroll", keepInPlace);

    return () => {
      window.removeEventListener("resize", onWindowResize);
      root.classList.remove("in-browser");
      root.style.removeProperty("--app-height");
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", keepInPlace);
      window.removeEventListener("scroll", resetScroll);
      vv?.removeEventListener("resize", onResize);
      vv?.removeEventListener("scroll", keepInPlace);
      timers.forEach((id) => window.clearTimeout(id));
      // (the keyboard may still be going down: keep the next screen in place)
      settleScrollAfterKeyboard();
    };
  }, []);
}

interface KeyboardReserveProps {
  /** Focus the word input (opens the device keyboard) */
  onActivate?: () => void;
}

/**
 * Mobile: empty fixed space at the bottom where the device keyboard appears,
 * so opening/closing it doesn't move anything on screen. If the keyboard
 * gets closed, tapping this space opens it again.
 */
export default function KeyboardReserve({ onActivate }: KeyboardReserveProps) {
  const { t } = useTranslation();
  useKeyboardHeight();
  // The game's phone layout hangs on it (html / body.kb-reserve)
  useRootClass("kb-reserve");

  // A computer in a narrow window (it gets the phone layout) has its own
  // keyboard: no space to keep and no "tap here to type". The element stays
  // (empty) so the screen keeps the phone game layout that fits one screen
  if (!touchKeyboard) return <div className="keyboard-reserve keyboard-reserve--none" aria-hidden="true" />;

  return (
    <button
      type="button"
      className="keyboard-reserve"
      aria-label={t("game.inputWord")}
      tabIndex={-1}
      // Keep the input focused (keyboard open) when tapping here
      onMouseDown={(e) => e.preventDefault()}
      onClick={onActivate}
    >
      {/* Only seen while the keyboard is closed (it covers this space) */}
      <span className="keyboard-reserve__hint">{t("game.tapToType")}</span>
    </button>
  );
}
