/**
 * Every window of the game: the dark backdrop, the box and its cross. Outside
 * the box, the cross and Esc do the same (`onClose`; without it, for now it
 * can't be closed: a chest still opening…). With one window over another,
 * Esc closes only the one on top.
 *
 * The box is `.modal__content`; `className` adds the window's own.
 */
import { useEffect, useRef, type CSSProperties, type KeyboardEventHandler, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import closeIcon from "../assets/close.svg";

type Close = (() => void) | undefined;

/** The windows open now, the one on top last */
const stack: { current: Close }[] = [];

// (one listener for all of them, before the page's own keys: the lobby's,
// FIESTA's host… have Esc for other things)
function onEscape(e: KeyboardEvent) {
  if (e.key !== "Escape" || e.isComposing) return;
  const close = stack[stack.length - 1]?.current;
  // («Cómo se juega», over everything, has its own Esc)
  if (!close || document.querySelector(".ob, .ob-cover")) return;
  e.stopPropagation();
  close();
}

/** Esc for something open inside a page or a window (`on`: only then) */
export function useEscape(onClose: Close, on = true) {
  const latest = useRef(onClose);
  latest.current = onClose;
  useEffect(() => {
    if (!on) return;
    if (!stack.length) window.addEventListener("keydown", onEscape, true);
    stack.push(latest);
    return () => {
      stack.splice(stack.indexOf(latest), 1);
      if (!stack.length) window.removeEventListener("keydown", onEscape, true);
    };
  }, [on]);
}

/** The cross on the corner; on its own, for a window that has it elsewhere */
export function ModalClose({ onClose, autoFocus }: { onClose: Close; autoFocus?: boolean }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      className="modal__close btn btn--lost btn--xs"
      onClick={onClose}
      aria-label={t("common.close")}
      autoFocus={autoFocus}
    >
      <img src={closeIcon} alt="" width={16} height={16} />
    </button>
  );
}

export default function Modal({
  label,
  onClose,
  className = "",
  boxClass = "modal__content",
  backdropClassName = "",
  role = "dialog",
  closeButton = true,
  style,
  onBoxClick,
  onKeyDown,
  children,
}: {
  /** What it is, for screen readers */
  label: string;
  onClose: Close;
  className?: string;
  /** "": a box with a look of its own */
  boxClass?: string;
  backdropClassName?: string;
  role?: "dialog" | "alertdialog";
  /** false: it closes with a button of its own */
  closeButton?: boolean;
  style?: CSSProperties;
  /** A tap anywhere on the box */
  onBoxClick?: () => void;
  onKeyDown?: KeyboardEventHandler<HTMLDivElement>;
  children: ReactNode;
}) {
  useEscape(onClose);
  return createPortal(
    <div className={`modal open ${backdropClassName}`} onClick={onClose} onKeyDown={onKeyDown} role="presentation">
      <div
        className={`${boxClass} ${className}`}
        style={style}
        onClick={(e) => {
          e.stopPropagation();
          onBoxClick?.();
        }}
        role={role}
        aria-modal="true"
        aria-label={label}
      >
        {closeButton && <ModalClose onClose={onClose} />}
        {children}
      </div>
    </div>,
    document.body,
  );
}
