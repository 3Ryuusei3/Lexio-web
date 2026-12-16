import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";

import useRootClass from "../hooks/useRootClass";
import { usePlayLanguage } from "../i18n/playLanguage";
import { releaseMobileKeyboard } from "../utils/mobileKeyboard";
import { sfx } from "../utils/sfx";
import { isBoardLetter, keyboardRows, type LetterCounts } from "../domain/keyboardLetters";

/** Holding ⌫: first repeat after this, then one every REPEAT_MS */
const HOLD_MS = 420;
const REPEAT_MS = 75;

/** The keys that aren't letters (their data-k) */
const BACK = "⌫";
const SEND = "⏎";

interface LexioKeyboardProps {
  /** Letters that can be typed (null: all of them) */
  letters?: LetterCounts;
  /** Nothing to type (round over): drawn, all keys off */
  disabled?: boolean;
  onLetter?: (letter: string) => void;
  onBackspace?: () => void;
  onEnter?: () => void;
}

/** A key's click (the game's sound setting decides) and, on Android, a
 *  short vibration (Safari has none) */
const click = () => {
  navigator.vibrate?.(8);
  sfx("tickSoft", { volume: 0.35 });
};

const LetterKey = memo(function LetterKey({ letter, off }: { letter: string; off: boolean }) {
  return (
    <span className={`lexio-key ${off ? "is-off" : ""}`} data-k={letter} role="button" aria-disabled={off}>
      {letter}
    </span>
  );
});

/**
 * LEXIO's own keyboard for phones: drawn in the page with a fixed height
 * (the device keyboard never opens). Like word games on the web (Wordle):
 * three rows of tall keys across the whole width, QWERTY with Ñ in
 * Spanish, ⌫ at the end of the second row and ENVIAR (two keys) at the end of
 * the third. A key sinks and acts the moment it is touched (letters going
 * in on release got lost: the phone cancels touches when typing fast)
 * (⌫ deletes on touch and keeps on while held). Every touch goes to the
 * nearest key: the gaps between keys aren't dead.
 *
 * The board's letters light up (and stay lit however many times they are
 * typed), never giving away more than the screen shows (see
 * `allowedLetters`). A physical keyboard (Bluetooth, a tablet's) types too.
 */
export default function LexioKeyboard({
  letters = null,
  disabled = false,
  onLetter,
  onBackspace,
  onEnter,
}: LexioKeyboardProps) {
  const { t } = useTranslation();
  const language = usePlayLanguage();
  const rows = useMemo(() => keyboardRows(language), [language]);
  const ref = useRef<HTMLDivElement>(null);
  // The game's phone layout hangs on it (as with the device keyboard's space)
  useRootClass("kb-reserve");
  useRootClass("own-kb");

  const isOff = useCallback((ch: string) => disabled || !isBoardLetter(ch, letters), [disabled, letters]);

  // Latest handlers for the touches, the hold timer and a physical keyboard
  const handlers = useRef({ onLetter, onBackspace, onEnter, isOff, disabled });
  handlers.current = { onLetter, onBackspace, onEnter, isOff, disabled };

  // (a tap that started the game may have brought the device's keyboard up)
  useEffect(() => {
    releaseMobileKeyboard();
    const el = document.activeElement as HTMLElement | null;
    if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA")) el.blur();
  }, []);

  // Its height, for what is centred over it (the big signs)
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement;
    const apply = () => root.style.setProperty("--own-kb-height", `${el.offsetHeight}px`);
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty("--own-kb-height");
    };
  }, []);

  // A physical keyboard: letters, ⌫ and Enter (not while another field or
  // a window has the focus)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const h = handlers.current;
      if (h.disabled || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.closest?.("[role=dialog]"))) return;
      if (e.key === "Enter") {
        e.preventDefault();
        h.onEnter?.();
      } else if (e.key === "Backspace") {
        e.preventDefault();
        h.onBackspace?.();
      } else if (e.key.length === 1) {
        const ch = e.key.toLowerCase();
        if (!/^[a-zñ]$/.test(ch)) return;
        e.preventDefault();
        if (!h.isOff(ch)) h.onLetter?.(ch);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // ---- Touches --------------------------------------------------------
  /** Each finger on the keyboard: the key it came down on */
  const fingers = useRef(new Map<number, HTMLElement>());
  const holdTimer = useRef<number | null>(null);
  const stopHold = () => {
    if (holdTimer.current !== null) window.clearTimeout(holdTimer.current);
    holdTimer.current = null;
  };
  useEffect(() => stopHold, []);

  /** The key under (x, y), or the closest one: no dead gaps */
  const nearest = (x: number, y: number): HTMLElement | null => {
    let best: HTMLElement | null = null;
    let bestD = Infinity;
    for (const el of ref.current?.querySelectorAll<HTMLElement>("[data-k]") ?? []) {
      const r = el.getBoundingClientRect();
      const dx = Math.max(r.left - x, 0, x - r.right);
      const dy = Math.max(r.top - y, 0, y - r.bottom);
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = el;
        if (d === 0) break;
      }
    }
    return best;
  };

  const press = (el: HTMLElement | null | undefined, on: boolean) => el?.classList.toggle("is-down", on);

  /** A finger comes down: its key acts at once (a touch the phone cancels
   *  afterwards, as it often does when typing fast, has already counted) */
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const h = handlers.current;
    if (h.disabled) return;
    const el = nearest(e.clientX, e.clientY);
    if (!el) return;
    ref.current?.setPointerCapture?.(e.pointerId);
    press(el, true);
    fingers.current.set(e.pointerId, el);
    const id = el.dataset.k!;
    if (id !== BACK && id !== SEND && h.isOff(id)) {
      el.classList.remove("is-nope");
      void el.offsetWidth;
      el.classList.add("is-nope");
      return;
    }
    click();
    if (id === SEND) h.onEnter?.();
    else if (id === BACK) {
      // ⌫: keeps on deleting while held
      stopHold();
      h.onBackspace?.();
      const repeat = () => {
        handlers.current.onBackspace?.();
        holdTimer.current = window.setTimeout(repeat, REPEAT_MS);
      };
      holdTimer.current = window.setTimeout(repeat, HOLD_MS);
    } else h.onLetter?.(id);
  };

  /** The finger lifts: the key comes back up */
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = fingers.current.get(e.pointerId);
    fingers.current.delete(e.pointerId);
    press(el, false);
    if (el?.dataset.k === BACK) stopHold();
  };

  const onPointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = fingers.current.get(e.pointerId);
    fingers.current.delete(e.pointerId);
    press(el, false);
    if (el?.dataset.k === BACK) stopHold();
  };

  const [row1, row2, row3] = rows;
  return (
    <div
      ref={ref}
      className={`lexio-keyboard ${disabled ? "is-disabled" : ""}`}
      role="group"
      aria-label={t("game.inputWord")}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="lexio-keyboard__row">
        {row1.map((ch) => (
          <LetterKey key={ch} letter={ch} off={isOff(ch)} />
        ))}
      </div>
      <div className="lexio-keyboard__row">
        {row2.map((ch) => (
          <LetterKey key={ch} letter={ch} off={isOff(ch)} />
        ))}
        <span
          className="lexio-key lexio-key--back"
          data-k={BACK}
          role="button"
          aria-label={t("game.virtualKeyboardDelete")}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M9 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6-7z M12 9l6 6 M18 9l-6 6"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </div>
      <div className="lexio-keyboard__row">
        {row3.map((ch) => (
          <LetterKey key={ch} letter={ch} off={isOff(ch)} />
        ))}
        <span className="lexio-key lexio-key--send" data-k={SEND} role="button" aria-label={t("game.virtualKeyboardSend")}>
          {t("game.keyboardSend")}
        </span>
      </div>
    </div>
  );
}
