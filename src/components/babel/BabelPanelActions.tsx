import { useState } from "react";

import BackHomeButton from "../../atoms/BackHomeButton";
import FullscreenButton from "../../atoms/FullscreenButton";
import GameSound from "../../atoms/GameSound";
import HelpButton from "../../atoms/HelpButton";
import WordFeedbackModal from "../../atoms/WordFeedbackModal";
import useGameStore from "../../store/useGameStore";
import useMobileLayout from "../../hooks/useMobileLayout";

/** BABEL screens between floors: back, "¿falta algo?", full screen and
 *  sound in the panel's corners, like the other screens */
export default function BabelPanelActions() {
  const isMobile = useMobileLayout();
  const { lastLevelWords, gameDifficulty, playerName } = useGameStore();
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  return (
    <>
      {isMobile && <BackHomeButton className="back-control--corner" />}
      <div className="panel-actions">
        {!isMobile && <BackHomeButton />}
        <HelpButton onClick={() => setFeedbackOpen(true)} />
        <FullscreenButton />
        <GameSound />
      </div>
      <WordFeedbackModal
        isOpen={feedbackOpen}
        setModalOpen={setFeedbackOpen}
        lastLevelWords={lastLevelWords}
        difficulty={gameDifficulty}
        roomName={playerName}
      />
    </>
  );
}
