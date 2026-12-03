/** The main screen's frame: confetti falling behind the app's box */
import { useEffect, useLayoutEffect } from "react";
import { useTranslation } from "react-i18next";

import BackHomeButton from "../../atoms/BackHomeButton";
import FullscreenButton from "../../atoms/FullscreenButton";
import GameSound from "../../atoms/GameSound";
import { Confetti } from "./parts";
import { enterStage, leaveStage } from "../../store/useStageStore";
import { isMobileUserAgent } from "../../utils/mobileUserAgent";

/** Phones (and tablets) as the main screen: on their side, always. Locking
 *  works in full screen or the installed app on some (Android); otherwise
 *  the notice in the frame asks to turn it */
function lockLandscape() {
  if (!isMobileUserAgent()) return;
  const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
  o?.lock?.("landscape").catch(() => {
    /* not allowed here: the notice asks for it */
  });
}

export default function TvFrame({
  className,
  ribbon,
  confetti,
  party = false,
  children,
}: {
  className: string;
  ribbon?: string | null;
  /** How many pieces fall (the end screen: more) */
  confetti?: number;
  /** A blast of confetti first (the end) */
  party?: boolean;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  // The page as one stage while the TV is up (before the first paint)
  useLayoutEffect(() => {
    enterStage();
    return leaveStage;
  }, []);
  useEffect(() => {
    lockLandscape();
    document.addEventListener("fullscreenchange", lockLandscape);
    return () => document.removeEventListener("fullscreenchange", lockLandscape);
  }, []);
  return (
    <div className={`fiesta-tv ${className}`}>
      {/* Phones held upright: the main screen goes on its side */}
      <div className="fiesta-turn-notice" role="alert">
        <svg className="fiesta-turn-notice__phone" viewBox="0 0 64 64" aria-hidden="true">
          <rect x="6" y="18" width="52" height="28" rx="6" />
          <path d="M51 28v8" />
        </svg>
        <p className="fiesta-turn-notice__title">{t("rotate.title")}</p>
        <p className="fiesta-turn-notice__desc">{t("fiesta.tv.landscape")}</p>
      </div>
      <Confetti pieces={confetti} party={party} />
      <div className="game__container fiesta-box">
        <BackHomeButton className="back-control--corner" />
        <div className="panel-actions">
          <FullscreenButton />
          {/* Only the main screen has sound (the phones are silent) */}
          <GameSound />
        </div>
        {ribbon && <h1 className="screen-ribbon screen-ribbon--pink">{ribbon}</h1>}
        {children}
      </div>
    </div>
  );
}
