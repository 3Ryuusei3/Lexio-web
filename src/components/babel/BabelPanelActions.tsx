import { useState } from "react";

import BackHomeButton from "../../atoms/BackHomeButton";
import ModeHowtoButton from "../../atoms/ModeHowtoButton";
import FullscreenButton from "../../atoms/FullscreenButton";
import RoomCodeButton from "../../atoms/RoomCodeButton";
import GameSound from "../../atoms/GameSound";
import BabelCardsButton from "../../atoms/BabelCardsButton";
import useMobileLayout from "../../hooks/useMobileLayout";
import HelpButton from "../../atoms/HelpButton";
import WordFeedbackModal from "../../atoms/WordFeedbackModal";
import useGameFields from "../../store/useGameFields";

/** BABEL screens between floors: back, your cards (computers), "¿falta algo?", full screen and
 *  sound in the panel's corners, like the other screens */
export default function BabelPanelActions() {
  const {
    lastLevelWords,
    gameDifficulty,
    playerName,
  } = useGameFields(
    "lastLevelWords",
    "gameDifficulty",
    "playerName",
  );
  const isMobile = useMobileLayout();
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  return (
    <>
      {/* Back, always on the left (as on the home screen) */}
      <BackHomeButton className="back-control--corner" />
        {/* Next to it, the mode: how it is played */}
        <ModeHowtoButton />
        {!isMobile && <BabelCardsButton />}
      <div className="panel-actions">
        <HelpButton onClick={() => setFeedbackOpen(true)} />
        <RoomCodeButton />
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
