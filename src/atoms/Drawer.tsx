/**
 * A window on a phone, at the foot of the screen, by the thumb: it slides up
 * from the edge and closes by dragging it down, on its handle, outside it or
 * with Esc: it has no close button (asked for by the user). What doesn't fit scrolls inside:
 * then the drag only closes from the top of it. For any screen of the game
 * (asked for by the user); on a computer, a plain `Modal`.
 * Opened with the keyboard up (in the middle of a round), the keyboard goes
 * down, or it would cover it, and comes back with the tap that closes it.
 */
import { useCallback, useEffect, useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import "../drawer.scss";
import { isMobileUserAgent } from "../utils/mobileUserAgent";
import Modal from "./Modal";

/** Let go this far down (or this fast), it closes; if not, it goes back */
const CLOSE_PX = 90;
const CLOSE_SPEED = 0.5;
/** Until the finger moves this much, it isn't known where it goes */
const AXIS_PX = 8;
const LEAVE_MS = 180;

/** What scrolls under the finger isn't at its top: the finger is its */
function scrolled(from: EventTarget | null, box: HTMLElement) {
  for (let el = from as HTMLElement | null; el && el !== box; el = el.parentElement)
    if (el.scrollTop > 0) return true;
  return false;
}

export default function Drawer({
  title,
  heading,
  className = "",
  onClose,
  foot,
  children,
}: {
  title: string;
  /** What is seen as its title, when it isn't just the text (null: nothing,
   *  what it shows has its own) */
  heading?: ReactNode;
  className?: string;
  /** Without it, for now it can't be closed (a chest still opening…) */
  onClose?: () => void;
  /** Its buttons, if any: they stay while the rest scrolls */
  foot?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const grip = useRef<HTMLButtonElement>(null);
  const latest = useRef(onClose);
  latest.current = onClose;
  const leaving = useRef(false);

  // The field that had the keyboard
  const typing = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const el = document.activeElement;
    if (!isMobileUserAgent() || !(el instanceof HTMLInputElement)) return;
    typing.current = el;
    el.blur();
  }, []);

  const close = useCallback(() => {
    const box = grip.current?.parentElement;
    if (leaving.current || !latest.current) return;
    leaving.current = true;
    // (now, inside the tap: later iOS wouldn't open the keyboard)
    if (typing.current?.isConnected) typing.current.focus({ preventScroll: true });
    if (box) {
      box.style.transition = `transform ${LEAVE_MS}ms ease-in`;
      box.style.transform = "translateY(100%)";
      box.parentElement?.classList.add("is-leaving");
    }
    setTimeout(() => latest.current?.(), box ? LEAVE_MS : 0);
  }, []);

  // (not React's: its touchmove can't stop the page from moving too)
  useEffect(() => {
    const box = grip.current?.parentElement;
    if (!box) return;
    let from: { x: number; y: number; at: number } | null = null;
    let dragging = false;
    const start = (e: TouchEvent) => {
      dragging = false;
      from =
        e.touches.length === 1 && !leaving.current && latest.current && !scrolled(e.target, box)
          ? { x: e.touches[0].clientX, y: e.touches[0].clientY, at: e.timeStamp }
          : null;
    };
    const move = (e: TouchEvent) => {
      if (!from) return;
      const dx = e.touches[0].clientX - from.x;
      const dy = e.touches[0].clientY - from.y;
      if (!dragging) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < AXIS_PX) return;
        // (sideways, or up: not its gesture)
        if (dy <= Math.abs(dx)) {
          from = null;
          return;
        }
        dragging = true;
        box.style.transition = "none";
      }
      e.preventDefault();
      box.style.transform = `translateY(${Math.max(0, dy)}px)`;
    };
    const end = (e: TouchEvent) => {
      if (!from || !dragging) return;
      // (nor a swipe to the next word, nor a tap)
      e.stopPropagation();
      if (e.cancelable) e.preventDefault();
      const dy = e.changedTouches[0].clientY - from.y;
      const speed = dy / Math.max(1, e.timeStamp - from.at);
      from = null;
      if (e.type === "touchend" && (dy > CLOSE_PX || (dy > AXIS_PX * 3 && speed > CLOSE_SPEED))) return close();
      box.style.transition = "transform 0.2s ease-out";
      box.style.transform = "";
    };
    box.addEventListener("touchstart", start, { passive: true });
    box.addEventListener("touchmove", move, { passive: false });
    box.addEventListener("touchend", end);
    box.addEventListener("touchcancel", end);
    return () => {
      box.removeEventListener("touchstart", start);
      box.removeEventListener("touchmove", move);
      box.removeEventListener("touchend", end);
      box.removeEventListener("touchcancel", end);
    };
  }, [close]);

  return (
    <Modal className={`drawer ${onClose ? "" : "is-locked"} ${className}`} backdropClassName="modal--drawer" label={title} onClose={close} closeButton={false}>
      <button ref={grip} type="button" className="drawer__grip" onClick={close} aria-label={t("common.close")} />
      {heading !== null && <h2 className="highlight drawer__title">{heading ?? title}</h2>}
      <div className="drawer__body">{children}</div>
      {foot && <div className="drawer__foot">{foot}</div>}
    </Modal>
  );
}
