/**
 * The box of CLÁSICO's and RETO DIARIO's screens after a round (GameLobby:
 * the next level; GameLost: the end): the difficulty, what each one tells,
 * back, «¿Falta algo?» with its window and the sound. The buttons go inside
 * the box on a computer, and stuck to the bottom of the screen on a phone.
 */
import { forwardRef, useState, type HTMLAttributes, type ReactNode } from "react";

import BackHomeButton from "../atoms/BackHomeButton";
import DifficultyTag from "../atoms/DifficultyTag";
import FullscreenButton from "../atoms/FullscreenButton";
import GameSound from "../atoms/GameSound";
import HelpButton from "../atoms/HelpButton";
import WordFeedbackModal from "../atoms/WordFeedbackModal";
import useMobileLayout from "../hooks/useMobileLayout";
import useGameFields from "../store/useGameFields";

interface Props extends HTMLAttributes<HTMLDivElement> {
  /** Its own class: `game__container--…` */
  kind: "lobby" | "lost";
  actions: ReactNode;
  /** On the left, next to the back arrow */
  left?: ReactNode;
  /** On the right, after «¿Falta algo?» */
  right?: ReactNode;
}

const ResultScreen = forwardRef<HTMLDivElement, Props>(function ResultScreen(
  { kind, actions, left, right, children, ...box },
  ref,
) {
  const isMobile = useMobileLayout();
  const [asking, setAsking] = useState(false);
  const { gameDifficulty, lastLevelWords, playerName } = useGameFields(
    "gameDifficulty",
    "lastLevelWords",
    "playerName",
  );
  return (
    <>
      <div ref={ref} className={`game__container game__container--${kind} f-jc-c`} {...box}>
        <div className="difficulty-tag">
          <DifficultyTag gameDifficulty={gameDifficulty} />
        </div>
        {children}
        {!isMobile && actions}
        {/* Back, always on the left (as on the home screen) */}
        <BackHomeButton className="back-control--corner" />
        {left}
        {/* Top-right corner: "¿Falta algo?" next to the sound button */}
        <div className="panel-actions">
          <HelpButton onClick={() => setAsking(true)} />
          {right}
          <FullscreenButton />
          <GameSound />
        </div>
        <WordFeedbackModal
          isOpen={asking}
          setModalOpen={setAsking}
          lastLevelWords={lastLevelWords}
          difficulty={gameDifficulty}
          roomName={playerName}
        />
      </div>
      {isMobile && actions}
    </>
  );
});

export default ResultScreen;
