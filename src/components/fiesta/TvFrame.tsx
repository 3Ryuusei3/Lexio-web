/** The main screen's frame: confetti falling behind the app's box */
import { useLayoutEffect } from "react";

import BackHomeButton from "../../atoms/BackHomeButton";
import FullscreenButton from "../../atoms/FullscreenButton";
import GameSound from "../../atoms/GameSound";
import { Confetti } from "./parts";
import { enterStage, leaveStage } from "../../store/useStageStore";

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
  // The page as one stage while the TV is up (before the first paint)
  useLayoutEffect(() => {
    enterStage();
    return leaveStage;
  }, []);
  return (
    <div className={`fiesta-tv ${className}`}>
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
