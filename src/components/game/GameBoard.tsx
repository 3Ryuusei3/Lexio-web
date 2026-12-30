/**
 * The round's board, the same for whoever plays alone, the room's host and
 * the players on their devices (HostGameView, PlayerGameView): the HUD, the
 * boss's or MODO LEXIO's ribbons, the letters and the list. Each view puts
 * its own field under it (`children`).
 */
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { BabelBossRibbon, BabelEliteRibbon, useBabelNotice } from "../../atoms/BabelFloorBar";
import BabelBat from "../../atoms/BabelBat";
import FullscreenButton from "../../atoms/FullscreenButton";
import GameHud, { type ArcadeHudInfo } from "../../atoms/GameHud";
import GameSound from "../../atoms/GameSound";
import SelectedWord from "../../atoms/SelectedWord";
import WarningMessage from "../../atoms/WarningMessage";
import WordList from "../../atoms/WordList";
import { RUNNING_OUT_OF_TIME_PERCENTAGE } from "../../constant";
import { NO_MECHANICS } from "../../constant/noMechanics";
import type { ArcadeRoundState } from "../../hooks/useArcadeRound";
import useMobileLayout from "../../hooks/useMobileLayout";
import useMobileUserAgent from "../../hooks/useMobileUserAgent";
import useRootClass from "../../hooks/useRootClass";
import type { LightningPhase } from "../../modes/arcade/lexio";
import type { BabelFloorState } from "../../modes/babel/useBabelFloor";
import useBabelListHints from "../../modes/babel/useBabelListHints";
import type Difficulty from "../../types/Difficulty";
import type Mechanics from "../../types/Mechanics";
import type ShuffledWordObjectType from "../../types/ShuffledWordObject";
import type Word from "../../types/Word";
import type { GiftHint } from "../../utils/giftHints";
import { LexioRibbon } from "./LexioParts";

/** What both views get from GameScreen and only the board uses */
export interface BoardProps {
  /** The round is ending with its sign: the clock stays where it was */
  clockStopped?: boolean;
  words: Word[];
  correctWordsPoints: () => number;
  goalPoints: number;
  percentage: number;
  timeLeft: number;
  startedAt: number;
  durationMs: number;
  /** BABEL floor (status bar, boss, climbing, boss effects on the board) */
  babel?: BabelFloorState;
  /** INFINITO arcade: lives, streak, era (the HUD) */
  arcade?: ArcadeHudInfo;
  /** INFINITO arcade, the round: LEXIO bar, MODO LEXIO, hint letters */
  arcadeRound?: ArcadeRoundState;
}

export default function GameBoard({
  clockStopped,
  words,
  correctWordsPoints,
  goalPoints,
  percentage,
  timeLeft,
  startedAt,
  durationMs,
  babel,
  arcade,
  arcadeRound,
  className = "",
  level,
  difficulty,
  letters,
  mechanics = NO_MECHANICS,
  showLettersPercentage,
  playerName,
  wordPoints,
  lightning,
  hints,
  children,
}: BoardProps & {
  className?: string;
  level: number;
  difficulty: Difficulty;
  /** Missing: a player still waiting for the host's */
  letters?: ShuffledWordObjectType[];
  mechanics?: Mechanics;
  showLettersPercentage: number;
  playerName: string;
  /** Points of a found word (shown on its row) */
  wordPoints?: (word: string) => number;
  /** RELÁMPAGO: its letter and where the strike is */
  lightning?: { phase: LightningPhase; letter: string | null };
  /** The gift letter and the mode's hints on this board */
  hints: GiftHint[];
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const { listHints, wrapped } = useBabelListHints(babel, hints);
  const isMobile = useMobileUserAgent();
  // Mobile layout: "back" goes next to the level box (top row); desktop:
  // the panel's top-left corner
  const isMobileLayout = useMobileLayout();
  useBabelNotice();
  // MODO LEXIO: the page turns into moving stripes (html.lexio-mode)
  const lexio = arcadeRound?.mode;
  useRootClass("lexio-mode", !!lexio);
  useRootClass("lexio-super", !!lexio?.super);
  useRootClass("lexio-hyper", lexio?.tier === 3);

  const state = [
    className,
    babel?.isBoss && "is-boss",
    babel?.eliteRules && "is-elite",
    babel?.hideWordLengths && "is-fog",
    lightning && lightning.phase !== "none" && `is-lightning-${lightning.phase}`,
    lexio && "is-lexio-mode",
    lexio?.super && "is-lexio-super",
    lexio?.tier === 3 && "is-lexio-hyper",
  ];

  return (
    <>
      <GameHud
        clockStopped={clockStopped}
        words={words}
        correctWordsPoints={correctWordsPoints}
        goalPoints={goalPoints}
        level={level}
        gameDifficulty={difficulty}
        timeLeft={timeLeft}
        startedAt={startedAt}
        durationMs={durationMs}
        percentage={percentage}
        RUNNING_OUT_OF_TIME_PERCENTAGE={RUNNING_OUT_OF_TIME_PERCENTAGE}
        SHOW_LETTERS_PERCENTAGE={showLettersPercentage}
        revealMark={Object.values(mechanics).some(Boolean)}
        lifeline={arcadeRound?.lifeline}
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
      <div
        className={`game__container ${state.filter(Boolean).join(" ")}`}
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
        {babel && <BabelEliteRibbon babel={babel} />}
        {babel?.bat && <BabelBat stage={babel.bat.stage} level={babel.isBoss ? 2 : 0} />}
        {arcadeRound && <LexioRibbon round={arcadeRound} />}
        <div className="game__header">
          <div className="v-section">
            {letters ? (
              <>
                <WarningMessage gameMechanics={mechanics} />
                <SelectedWord
                  shuffledWordObject={letters}
                  percentage={percentage}
                  gameMechanics={mechanics}
                  SHOW_LETTERS_PERCENTAGE={showLettersPercentage}
                  goldVowels={babel?.look.goldVowels}
                  tangled={babel?.look.tangled}
                  dimmed={babel?.dimmed}
                  stolenTiles={babel?.stolenTiles}
                  upsideTiles={babel?.upsideTiles}
                  eyeLetter={babel?.guard?.letters[0]}
                  startsAt={startedAt}
                />
              </>
            ) : (
              <p className="txt-center">{t("game.waitingForHost")}</p>
            )}
          </div>
        </div>
        {/* Always there: it is what everybody plays with (hints, presents).
            (`memo`: nothing made on the spot in its props) */}
        <WordList
          words={words}
          playerName={playerName}
          percentage={percentage}
          gameMechanics={mechanics}
          SHOW_LETTERS_PERCENTAGE={showLettersPercentage}
          wordPoints={wordPoints}
          revealedWords={babel?.revealedWords}
          hintWord={babel?.hintWord}
          hintLetters={babel?.hintLetters}
          minScoringLength={babel?.look.minScoringLength}
          bonusShort={babel?.look.bonusShort}
          bonusLong={babel?.look.bonusLong}
          fogColumns={babel?.fogColumns}
          offLengths={babel?.guard?.lengths}
          upsideWords={babel?.upsideWords}
          struckLetter={lightning?.phase === "letter" ? lightning.letter : null}
          // (the whole list in the fog: no hint letters on its "?" tiles)
          hints={listHints}
          wrapped={wrapped}
          onUnwrap={babel?.onUnwrap}
          lexioWords={arcadeRound?.lexioWords}
          lexioTiers={arcadeRound?.lexioTiers}
        />
        {children}
      </div>
    </>
  );
}
