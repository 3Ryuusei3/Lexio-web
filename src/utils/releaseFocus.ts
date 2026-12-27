import type { MouseEvent } from "react";

/** A row opened with the mouse doesn't keep the focus: Enter goes on to the
 *  next screen, as always (with the keyboard it stays, to close it again) */
export default function releaseFocus(e: MouseEvent<HTMLElement>) {
  const el = document.activeElement;
  if (e.detail > 0 && el instanceof HTMLElement && e.currentTarget.contains(el)) el.blur();
}
