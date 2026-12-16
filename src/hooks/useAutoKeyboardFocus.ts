import { useEffect, type RefObject } from "react";

import { autoKeyboard, keyboardFree } from "../utils/mobileKeyboard";

/**
 * Mobile app: the word input takes the focus at the start (the keyboard is
 * already open if this phone's tap started the round, see
 * primeMobileKeyboard; Android opens it anyway). In a browser tab never (see
 * autoKeyboard). A disabled input can't take the focus: in a room it comes
 * disabled until the round's clock arrives, so it takes it when it turns on,
 * from the hidden input that kept the keyboard up (keyboardFree)
 */
export default function useAutoKeyboardFocus(
  inputRef: RefObject<HTMLInputElement | null>,
  isMobile: boolean,
  enabled: boolean,
) {
  useEffect(() => {
    if (isMobile && enabled && autoKeyboard() && keyboardFree())
      inputRef.current?.focus({ preventScroll: true });
  }, [inputRef, isMobile, enabled]);
}
