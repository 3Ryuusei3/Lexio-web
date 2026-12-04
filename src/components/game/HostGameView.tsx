import { useRef } from "react";
import { useTranslation } from "react-i18next";

import GameHud from "../../atoms/GameHud";
import WordInput, { type WordInputHandle } from "../../atoms/WordInput";
import KeyboardReserve from "../../atoms/KeyboardReserve";
import useMobileUserAgent from "../../hooks/useMobileUserAgent";
import WarningMessage from "../../atoms/WarningMessage";
import WordList from "../../atoms/WordList";
import SelectedWord from "../../atoms/SelectedWord";
import GameSound from "../../atoms/GameSound";
import FullscreenButton from "../../atoms/FullscreenButton";
import useMobileLayout from "../../hooks/useMobileLayout";
import Word from "../../types/Word";
import Difficulty from "../../types/Difficulty";
import { RUNNING_OUT_OF_TIME_PERCENTAGE } from "../../constant";
import {
  BabelBossRibbon,
  BabelCaptainStrip,
  BabelInputActions,
  BabelInputHint,
  useBabelNotice,
} from "../../atoms/BabelFloorBar";
import type { BabelFloorState } from "../../modes/babel/useBabelFloor";
import { useClimbArmed } from "../../modes/babel/climbConfirm";
import type { LightningPhase } from "../../modes/arcade/lexio";
import type { ArcadeHudInfo } from "../../atoms/GameHud";

interface HostGameViewProps {
  words: Word[];
  correctWordsPoints: () => number;
  goalPoints: number;
  level: number;
  gameDifficulty: Difficulty;
  gameMechanics: {
    fake: boolean;
    hidden: boolean;
    first: boolean;
    dark: boolean;
    still: boolean;
    mirrored: boolean;
  };
  shuffledWordObject: any;
  percentage: number;
  showLettersPercentage: number;
  timeLeft: number;
  startedAt: number;
  durationMs: number;
  playerName: string;
  players: "single" | "multi";
  inputWord: string;
  handleChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  handleKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  possibleWords: string[];
  correctWords: string[];
  volume: number;
  /** BABEL floor (status bar, boss, climbing, boss effects on the board) */
  babel?: BabelFloorState;
  /** Points of a found word (shown on its row) */
  wordPoints?: (word: string) => number;
  /** INFINITO arcade, goal reached: ends the round (TERMINAR) */
  onFinish?: () => void;
  /** INFINITO arcade: lives, streak, era (the HUD) */
  arcade?: ArcadeHudInfo;
  /** RELÁMPAGO: its letter and where the strike is */
  lightning?: { phase: LightningPhase; letter: string };
}

/** INFINITO arcade: ends the round once the goal is reached (two taps) */
function ArcadeFinishButton({ onFinish }: { onFinish: () => void }) {
  const { t } = useTranslation();
  const armed = useClimbArmed();
  return (
    <button
      type="button"
      className={`btn btn--babel babel-climb-btn babel-climb-btn--input arcade-finish-btn ${armed ? "is-armed" : ""}`}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onFinish}
    >
      {armed ? t("arcade.finishAgain") : `■ ${t("arcade.finish")}`}
    </button>
  );
}

export default function HostGameView({
  words,
  correctWordsPoints,
  goalPoints,
  level,
  gameDifficulty,
  gameMechanics,
  shuffledWordObject,
  percentage,
  showLettersPercentage,
  timeLeft,
  startedAt,
  durationMs,
  playerName,
  players,
  inputWord,
  handleChange,
  handleKeyDown,
  possibleWords,
  correctWords,
  volume,
  babel,
  wordPoints,
  onFinish,
  lightning,
  arcade,
}: HostGameViewProps) {
  const { t } = useTranslation();
  const wordInputRef = useRef<WordInputHandle>(null);
  const isMobile = useMobileUserAgent();
  // Mobile layout: "back" goes next to the level box (top row); desktop:
  // the panel's top-left corner
  const isMobileLayout = useMobileLayout();
  useBabelNotice();

  const input = players === "single" && (
    <WordInput
      ref={wordInputRef}
      inputWord={inputWord}
      handleChange={handleChange}
      handleKeyDown={handleKeyDown}
      possibleWords={possibleWords}
      correctWords={correctWords}
      percentage={percentage}
      volume={volume}
      placeholder={
        onFinish
          ? t(isMobileLayout ? "arcade.keepGoingShort" : "arcade.keepGoing")
          : babel?.canClimb
          ? babel.isBoss
            ? t("babel.bossKeepGoing")
            : t(isMobileLayout ? "babel.keepGoingShort" : "babel.keepGoing")
          : undefined
      }
    />
  );

  return (
    <>
      <GameHud
        words={words}
        correctWordsPoints={correctWordsPoints}
        goalPoints={goalPoints}
        level={level}
        gameDifficulty={gameDifficulty}
        timeLeft={timeLeft}
        startedAt={startedAt}
        durationMs={durationMs}
        percentage={percentage}
        RUNNING_OUT_OF_TIME_PERCENTAGE={RUNNING_OUT_OF_TIME_PERCENTAGE}
        SHOW_LETTERS_PERCENTAGE={showLettersPercentage}
        babel={babel}
        arcade={arcade}
        trailing={
          !isMobileLayout ? (
            <>
              <FullscreenButton className="volume-control--hud" />
              <GameSound className="volume-control--hud" />
            </>
          ) : undefined
        }
      />
      {babel && players === "multi" && <BabelCaptainStrip />}
      <div
        className={`game__container ${babel?.isBoss ? "is-boss" : ""} ${babel?.blackout ? "is-blackout" : ""} ${babel?.hideWordLengths ? "is-fog" : ""} ${lightning && lightning.phase !== "none" ? `is-lightning-${lightning.phase}` : ""}`}
        // Mobile: tapping the board must not close the device keyboard
        onMouseDown={
          isMobile
            ? (e) => {
                if (!(e.target instanceof HTMLInputElement)) e.preventDefault();
              }
            : undefined
        }
      >
        {babel && <BabelBossRibbon babel={babel} />}
        <div className="game__header">
          <div className="v-section">
            <WarningMessage gameMechanics={gameMechanics} />
            <SelectedWord
              shuffledWordObject={shuffledWordObject}
              percentage={percentage}
              gameMechanics={gameMechanics}
              SHOW_LETTERS_PERCENTAGE={showLettersPercentage}
              goldVowels={babel?.look.goldVowels}
              tangled={babel?.look.tangled}
            />
          </div>
        </div>
        <WordList
          words={words}
          playerName={playerName}
          percentage={percentage}
          gameMechanics={gameMechanics}
          SHOW_LETTERS_PERCENTAGE={showLettersPercentage}
          wordPoints={wordPoints}
          revealedWords={babel?.revealedWords}
          hintWord={babel?.hintWord}
            hintLetters={babel?.hintLetters}
            minScoringLength={babel?.look.minScoringLength}
            bonusShort={babel?.look.bonusShort}
            bonusLong={babel?.look.bonusLong}
            struckLetter={lightning?.phase === "letter" ? lightning.letter : null}
        />
        {babel && input ? (
          <>
            <div className="babel-input-row">
              {input}
              <BabelInputActions babel={babel} showFreeze />
            </div>
            {!isMobileLayout && <BabelInputHint babel={babel} />}
          </>
        ) : onFinish && input ? (
          <div className="babel-input-row">
            {input}
            <ArcadeFinishButton onFinish={onFinish} />
          </div>
        ) : (
          input
        )}
        {/* Phones: sound in the board's top-right corner */}
        {isMobileLayout && <GameSound className="volume-control--panel" />}
      </div>
      {isMobile && players === "single" && (
        <KeyboardReserve onActivate={() => wordInputRef.current?.focus()} />
      )}
    </>
  );
}
