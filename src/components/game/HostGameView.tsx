import { useRef } from "react";
import { useTranslation } from "react-i18next";
import type { GiftHint } from "../../utils/giftHints";

import WordInput, { type WordInputHandle } from "../../atoms/WordInput";
import KeyboardReserve from "../../atoms/KeyboardReserve";
import useMobileLayout from "../../hooks/useMobileLayout";
import ShuffledWordObjectType from "../../types/ShuffledWordObject";
import Difficulty from "../../types/Difficulty";
import {
  BabelInputActions,
  BabelInputHint,
  BabelStatusPills,
} from "../../atoms/BabelFloorBar";
import GameBoard, { type BoardProps } from "./GameBoard";
import { ArcadeFinishButton, LexioField } from "./LexioParts";
import type Mechanics from "../../types/Mechanics";
import type { LightningPhase } from "../../modes/arcade/lexio";

interface HostGameViewProps extends BoardProps {
  /** The gift letter and the mode's hints on this board (GameScreen) */
  hints: GiftHint[];
  level: number;
  gameDifficulty: Difficulty;
  gameMechanics: Mechanics;
  shuffledWordObject: ShuffledWordObjectType[];
  showLettersPercentage: number;
  playerName: string;
  players: "single" | "multi";
  inputWord: string;
  handleChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  handleKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  possibleWords: string[];
  correctWords: string[];
  volume: number;
  /** Points of a found word (shown on its row) */
  wordPoints?: (word: string) => number;
  /** INFINITO arcade, goal reached: ends the round (TERMINAR) */
  onFinish?: () => void;
  /** RELÁMPAGO: its letter and where the strike is */
  lightning?: { phase: LightningPhase; letter: string };
}

export default function HostGameView({
  level,
  gameDifficulty,
  gameMechanics,
  shuffledWordObject,
  showLettersPercentage,
  playerName,
  players,
  inputWord,
  handleChange,
  handleKeyDown,
  possibleWords,
  correctWords,
  volume,
  wordPoints,
  onFinish,
  lightning,
  hints,
  ...board
}: HostGameViewProps) {
  const { t } = useTranslation();
  const { percentage, babel, arcadeRound } = board;
  const wordInputRef = useRef<WordInputHandle>(null);
  const isMobileLayout = useMobileLayout();

  const input = players === "single" && (
    <WordInput
      ref={wordInputRef}
      inputWord={inputWord}
      handleChange={handleChange}
      handleKeyDown={handleKeyDown}
      possibleWords={possibleWords}
      correctWords={correctWords}
      percentage={percentage}
      // (BABEL, Prórroga: the clock at 0 isn't the end; the input stays on,
      // or a phone's keyboard would close)
      disabled={percentage === 0 && !babel?.status.calmReady}
      volume={volume}
      placeholder={
        babel?.canClimb
          ? babel.isBoss
            ? t("babel.bossKeepGoing")
            : t(isMobileLayout ? "babel.keepGoingShort" : "babel.keepGoing")
          : undefined
      }
    />
  );

  return (
    <>
      <GameBoard
        {...board}
        level={level}
        difficulty={gameDifficulty}
        letters={shuffledWordObject}
        mechanics={gameMechanics}
        showLettersPercentage={showLettersPercentage}
        playerName={playerName}
        wordPoints={wordPoints}
        lightning={lightning}
        hints={hints}
      >
        {babel && input ? (
          <>
            <div className="babel-input-row">
              {/* (LEXIO, always on in BABEL: its bar in the field) */}
              {arcadeRound ? (
                <LexioField round={arcadeRound} marks={<BabelStatusPills babel={babel} />}>
                  {input}
                </LexioField>
              ) : (
                <>
                  {input}
                  <BabelStatusPills babel={babel} />
                </>
              )}
              <BabelInputActions babel={babel} showFreeze />
            </div>
            {!isMobileLayout && <BabelInputHint babel={babel} />}
          </>
        ) : arcadeRound && input ? (
          <div className="babel-input-row">
            <LexioField round={arcadeRound}>{input}</LexioField>
            {onFinish && <ArcadeFinishButton onFinish={onFinish} />}
          </div>
        ) : onFinish && input ? (
          <div className="babel-input-row">
            {input}
            <ArcadeFinishButton onFinish={onFinish} />
          </div>
        ) : arcadeRound ? (
          // Room's main screen (the host doesn't play): the room's bar,
          // and TERMINAR once the goal is reached
          <div className="babel-input-row">
            <LexioField round={arcadeRound}>
              <input
                type="text"
                readOnly
                tabIndex={-1}
                aria-hidden="true"
                className="lexio-field__display"
                placeholder={t("arcade.lexioBar")}
                value=""
              />
            </LexioField>
            {onFinish && <ArcadeFinishButton onFinish={onFinish} />}
          </div>
        ) : onFinish ? (
          // Room's main screen (the host doesn't play): just TERMINAR
          <div className="babel-input-row">
            <ArcadeFinishButton onFinish={onFinish} />
          </div>
        ) : (
          input
        )}
      </GameBoard>
      {/* By the layout, not the device: it is what makes the phone board fit
          one screen (a narrow window on a computer keeps no keyboard space) */}
      {isMobileLayout && players === "single" && (
        <KeyboardReserve onActivate={() => wordInputRef.current?.focus()} />
      )}
    </>
  );
}
