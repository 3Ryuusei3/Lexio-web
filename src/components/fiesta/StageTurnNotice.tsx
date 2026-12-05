/**
 * FIESTA's main screen on a phone: always on its side. Held upright, this
 * covers everything until it turns (CSS: portrait, touch, on a stage); the
 * app's own "play upright" notice is hidden on a stage. Locking the
 * orientation works in full screen or the installed app on some phones. It
 * has a way out (SALIR: closes the room, asking first) for whoever doesn't
 * want to turn it.
 */
import { useEffect } from "react";
import { useTranslation } from "react-i18next";

import { useNavigate } from "react-router-dom";

import { useIsStage } from "../../store/useStageStore";
import { requestExit } from "../../utils/leaveToHome";
import { isMobileUserAgent } from "../../utils/mobileUserAgent";

function lockLandscape() {
  if (!isMobileUserAgent()) return;
  const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
  o?.lock?.("landscape").catch(() => {
    /* not allowed here: the notice asks for it */
  });
}

export default function StageTurnNotice() {
  const { t } = useTranslation();
  const stage = useIsStage();
  const navigate = useNavigate();
  useEffect(() => {
    if (!stage) return;
    lockLandscape();
    document.addEventListener("fullscreenchange", lockLandscape);
    return () => document.removeEventListener("fullscreenchange", lockLandscape);
  }, [stage]);
  if (!stage) return null;
  return (
    <div className="fiesta-turn-notice" role="alert">
      <svg className="fiesta-turn-notice__phone" viewBox="0 0 64 64" aria-hidden="true">
        <rect x="6" y="18" width="52" height="28" rx="6" />
        <path d="M51 28v8" />
      </svg>
      <p className="fiesta-turn-notice__title">{t("rotate.title")}</p>
      <p className="fiesta-turn-notice__desc">{t("fiesta.tv.landscape")}</p>
      {/* A way out without turning the phone: closes the room (asks first) */}
      <button type="button" className="btn btn--ghost fiesta-turn-notice__exit" onClick={() => requestExit(navigate)}>
        ‹ {t("fiesta.tv.leave")}
      </button>
    </div>
  );
}
