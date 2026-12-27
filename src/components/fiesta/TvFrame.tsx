/** The main screen's frame, with the confetti: falling all the time at the
 *  end, once over the box when somebody gets a round right */
import { useLayoutEffect } from "react";

import BackHomeButton from "../../atoms/BackHomeButton";
import FullscreenButton from "../../atoms/FullscreenButton";
import RoomCodeButton from "../../atoms/RoomCodeButton";
import GameSound from "../../atoms/GameSound";
import { Confetti } from "./parts";
import { enterStage, leaveStage } from "../../store/useStageStore";
import useFiestaStore from "../../store/useFiestaStore";
import { IN_A_GAME } from "../../modes/fiesta/types";

export default function TvFrame({
  className,
  ribbon,
  confetti = 0,
  cheer = false,
  party = false,
  children,
}: {
  className: string;
  ribbon?: string | null;
  /** How many pieces fall all the time (the end screen; none: 0) */
  confetti?: number;
  /** Confetti falling once (a round somebody got right) */
  cheer?: boolean;
  /** A blast of confetti first (the end) */
  party?: boolean;
  children: React.ReactNode;
}) {
  // (its QR, never during a game)
  const between = useFiestaStore((s) => !IN_A_GAME.includes(s.phase));
  // The page as one stage while the TV is up (before the first paint)
  useLayoutEffect(() => {
    enterStage();
    return leaveStage;
  }, []);
  return (
    <div className={`fiesta-tv ${className}`}>
      {confetti > 0 && <Confetti pieces={confetti} party={party} />}
      {cheer && <Confetti pieces={70} once />}
      <div className="game__container fiesta-box">
        <BackHomeButton className="back-control--corner" />
        <div className="panel-actions">
          {between && <RoomCodeButton />}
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
