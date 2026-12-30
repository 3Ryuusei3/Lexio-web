import { useEffect } from "react";
import { createPortal } from "react-dom";

import { sfx } from "../utils/sfx";

/**
 * A big moment of a round (MODO LEXIO, SÚPER LEXIO, a new era, a boss's
 * phase; its end: perfect, finished early, time up, failed, a life, the
 * end of the run): the
 * screen darkens, rays turn behind and a sign crosses the middle in 1,5 s
 * (SCREEN_SIGN_MS): fast in from the left, still a moment, fast out to the
 * right. Remount it (a new key) to play it again.
 */
export type ScreenSignTone =
  | "lexio"
  | "super"
  | "twist"
  | "hyper"
  | "perfect"
  | "done"
  | "time"
  | "lose"
  | "over"
  | "life"
  | "boss";

export default function ScreenSign({
  tone,
  text,
  small,
  sound = true,
}: {
  tone: ScreenSignTone;
  text: string;
  small?: string;
  /** Its whoosh, hit and shimmer (false: the moment has its own sound) */
  sound?: boolean;
}) {
  useEffect(() => {
    if (sound) sfx("sign");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return createPortal(
    <span className={`lexio-sign-layer lexio-sign-layer--${tone}`} aria-hidden="true">
      <span className="lexio-sign-layer__dim" />
      <span className="lexio-sign-layer__rays" />
      <span className="lexio-sign">
        {text}
        {small && <small>{small}</small>}
      </span>
    </span>,
    document.body,
  );
}
