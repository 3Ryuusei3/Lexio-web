import { useMemo, useRef } from "react";
import ScreenSign from "../../atoms/ScreenSign";
import { useTranslation } from "react-i18next";
import type { GiftHint } from "../../utils/giftHints";
import useBabelListHints from "../../modes/babel/useBabelListHints";

import GameHud from "../../atoms/GameHud";
import WordInput, { type WordInputHandle } from "../../atoms/WordInput";
import KeyboardReserve from "../../atoms/KeyboardReserve";
import LexioKeyboard from "../../atoms/LexioKeyboard";
import { allowedLetters } from "../../domain/keyboardLetters";
import { useOwnKeyboard } from "../../utils/ownKeyboard";
import useRootClass from "../../hooks/useRootClass";
import useSecondTicks from "../../hooks/useSecondTicks";
import useMobileUserAgent from "../../hooks/useMobileUserAgent";
import WarningMessage from "../../atoms/WarningMessage";
import WordList from "../../atoms/WordList";
import SelectedWord from "../../atoms/SelectedWord";
import GameSound from "../../atoms/GameSound";
import FullscreenButton from "../../atoms/FullscreenButton";
import useMobileLayout from "../../hooks/useMobileLayout";
import Word from "../../types/Word";
import ShuffledWordObjectType from "../../types/ShuffledWordObject";
import Difficulty from "../../types/Difficulty";
import { RUNNING_OUT_OF_TIME_PERCENTAGE } from "../../constant";
import {
  BabelBossRibbon,
  BabelEliteRibbon,
  BabelCaptainStrip,
  BabelInputActions,
  BabelInputHint,
  BabelStatusPills,
  useBabelNotice,
} from "../../atoms/BabelFloorBar";
import type { BabelFloorState } from "../../modes/babel/useBabelFloor";
import { useClimbArmed } from "../../modes/babel/climbConfirm";
import { fmtMultiplier, type LightningPhase } from "../../modes/arcade/lexio";
import type { ArcadeHudInfo } from "../../atoms/GameHud";
import type { ArcadeRoundState } from "../../hooks/useArcadeRound";

interface HostGameViewProps {
  /** The gift letter and the mode's hints on this board (GameScreen) */
  hints: GiftHint[];
  /** The round is ending with its sign: the clock stays where it was */
  clockStopped?: boolean;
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
  shuffledWordObject: ShuffledWordObjectType[];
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
  /** INFINITO arcade, the round: LEXIO bar, MODO LEXIO, hint letters */
  arcadeRound?: ArcadeRoundState;
  /** RELÁMPAGO: its letter and where the strike is */
  lightning?: { phase: LightningPhase; letter: string };
}

/**
 * INFINITO arcade: the LEXIO bar inside the field (it fills from the left
 * with the favicon's yellow stripes), the combo on its right; in MODO LEXIO
 * the whole field, moving, with the multiplier and the seconds left.
 */
export function LexioField({ round, children }: { round: ArcadeRoundState; children: React.ReactNode }) {
  const { t, i18n } = useTranslation();
  const hyper = round.mode?.tier === 3;
  const x = round.mode ? fmtMultiplier(round.mode.multiplier, i18n.language) : "";
  // Only the pill's seconds change
  const now = useSecondTicks(round.mode?.until);
  const left = round.mode ? Math.max(0, Math.ceil((round.mode.until - now) / 1000)) : 0;
  const pill = round.mode
    ? round.mode.super
      ? t(hyper ? "arcade.hyperPill" : "arcade.superPill", { x, s: left })
      : `×${x} · ${left} S`
    : round.combo >= 2
      ? t("arcade.combo", { n: round.combo })
      : null;
  return (
    <div
      className={`lexio-field ${round.mode ? "is-on" : ""} ${round.mode?.super ? "is-super" : ""} ${hyper ? "is-hyper" : ""}`}
      style={
        {
          "--fill": `${Math.round(round.fill * 100)}%`,
          "--super": `${Math.round(round.superFill * 100)}%`,
        } as React.CSSProperties
      }
    >
      {/* MODO LEXIO: the running stripes, under the see-through field */}
      {round.mode && <span className="lexio-field__run" aria-hidden="true" />}
      {/* …and along its bottom, the charge towards SÚPER LEXIO */}
      {round.mode && round.superFill < 1 && <span className="lexio-field__super" aria-hidden="true" />}
      {children}
      {pill && <span className="lexio-field__pill">{pill}</span>}
      {/* A word in MODO LEXIO / SÚPER LEXIO: its second, over the pill,
          and a soft glow round the field */}
      {round.mode && !!round.mode.ext && (
        <>
          <span
            key={`glow-${round.mode.ext}`}
            className={`lexio-field__glow ${round.mode.super ? "is-super" : ""}`}
            aria-hidden="true"
          />
          <span
            key={`gain-${round.mode.ext}`}
            className={`lexio-field__gain ${round.mode.super ? "is-super" : ""}`}
            aria-hidden="true"
          >
            {t(round.mode.super ? "arcade.superGain" : "arcade.lexioGain")}
          </span>
        </>
      )}
      {/* The era's rules win or lose seconds (LARGUITAS, CRISTAL) */}
      {round.clockFx && (
        <span
          key={round.clockFx.id}
          className={`lexio-field__clock ${round.clockFx.seconds > 0 ? "is-gain" : "is-loss"}`}
          aria-hidden="true"
        >
          {round.clockFx.seconds > 0 ? "+" : "−"}
          {Math.abs(round.clockFx.seconds)} S
        </span>
      )}
    </div>
  );
}

/** MODO LEXIO / SÚPER LEXIO: the ribbon over the board (it shoots in each
 *  time the mode starts); SÚPER LEXIO, also its big sign */
export function LexioRibbon({ round }: { round: ArcadeRoundState }) {
  const { t, i18n } = useTranslation();
  if (!round.mode) return null;
  const hyper = round.mode.tier === 3;
  const x = fmtMultiplier(round.mode.multiplier, i18n.language);
  return (
    <>
      <span
        key={round.mode.since ?? (round.mode.super ? "super" : "lexio")}
        className={`lexio-ribbon ${round.mode.super ? "lexio-ribbon--super" : ""} ${hyper ? "lexio-ribbon--hyper" : ""}`}
        role="status"
      >
        {round.mode.super
          ? t(hyper ? "arcade.hyperMode" : "arcade.superMode", { x })
          : t("arcade.lexioMode", { x })}
      </span>
      {/* SÚPER LEXIO comes in: its sign crosses the screen, fast in from
          one side, still a moment, out the other (the clock stops
          meanwhile, see GameScreen). MODO LEXIO, only the ribbon: it comes
          often and mustn't break the player's run */}
      {round.mode.since !== undefined && round.mode.sign && (
        <ScreenSign
          // (not the ribbon's key: two siblings with the same one, and the
          // ribbon stayed on screen after the mode)
          key={`sign-${round.mode.since}`}
          tone={hyper ? "hyper" : "super"}
          text={t(hyper ? "arcade.hyperSign" : "arcade.superSign")}
          small={`×${x}`}
          // (it has its own stinger)
          sound={false}
        />
      )}
    </>
  );
}

/** INFINITO arcade: ends the round once the goal is reached (two taps) */
export function ArcadeFinishButton({ onFinish }: { onFinish: () => void }) {
  const { t } = useTranslation();
  const armed = useClimbArmed();
  return (
    <button
      type="button"
      className={`btn babel-climb-btn babel-climb-btn--input arcade-finish-btn ${armed ? "is-armed" : ""}`}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onFinish}
    >
      {armed ? t("arcade.finishAgain") : t("arcade.finish")}
    </button>
  );
}

export default function HostGameView({
  clockStopped,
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
  arcadeRound,
  hints,
}: HostGameViewProps) {
  const { t } = useTranslation();
  const { listHints, wrapped } = useBabelListHints(babel, hints);
  const wordInputRef = useRef<WordInputHandle>(null);
  const isMobile = useMobileUserAgent();
  // Mobile layout: "back" goes next to the level box (top row); desktop:
  // the panel's top-left corner
  const isMobileLayout = useMobileLayout();
  useBabelNotice();
  // MODO LEXIO: the page turns into moving stripes (html.lexio-mode)
  useRootClass("lexio-mode", !!arcadeRound?.mode);
  useRootClass("lexio-super", !!arcadeRound?.mode?.super);
  useRootClass("lexio-hyper", arcadeRound?.mode?.tier === 3);

  // (BABEL, Prórroga: the clock at 0 isn't the end; the input stays on,
  // or a phone's keyboard would close)
  const inputOff = percentage === 0 && !babel?.status.calmReady;
  // LEXIO's keyboard instead of the device's (a phone's setting)
  const ownKeyboard = useOwnKeyboard() && players === "single";
  // What can be typed, from any keyboard: never more than the screen shows
  const blackout = babel?.blackoutTiles;
  const stolen = babel?.stolenTiles;
  const tangled = babel?.look.tangled;
  const letters = useMemo(
    () =>
      players === "single"
        ? allowedLetters(shuffledWordObject, gameMechanics, percentage, showLettersPercentage, {
            darkTiles: !!blackout?.length,
            stolenTiles: !!stolen?.length,
            tangled: !!tangled,
          })
        : null,
    [players, shuffledWordObject, gameMechanics, percentage, showLettersPercentage, blackout, stolen, tangled],
  );
  const input = players === "single" && (
    <WordInput
      ref={wordInputRef}
      inputWord={inputWord}
      handleChange={handleChange}
      handleKeyDown={handleKeyDown}
      possibleWords={possibleWords}
      correctWords={correctWords}
      percentage={percentage}
      disabled={inputOff}
      letters={letters}
      ownKeyboard={ownKeyboard}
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
      <GameHud
        clockStopped={clockStopped}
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
        revealMark={Object.values(gameMechanics).some(Boolean)}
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
        className={`game__container ${babel?.isBoss ? "is-boss" : ""} ${babel?.eliteRules ? "is-elite" : ""} ${babel?.blackout && !babel.blackoutTiles ? "is-blackout" : ""} ${babel?.hideWordLengths ? "is-fog" : ""} ${lightning && lightning.phase !== "none" ? `is-lightning-${lightning.phase}` : ""} ${arcadeRound?.mode ? "is-lexio-mode" : ""} ${arcadeRound?.mode?.super ? "is-lexio-super" : ""} ${arcadeRound?.mode?.tier === 3 ? "is-lexio-hyper" : ""}`}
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
        {arcadeRound && <LexioRibbon round={arcadeRound} />}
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
              darkTiles={babel?.blackoutTiles}
              stolenTiles={babel?.stolenTiles}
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
            fogColumns={babel?.fogColumns}
            struckLetter={lightning?.phase === "letter" ? lightning.letter : null}
            // (the whole list in the fog: no hint letters on its "?" tiles)
            hints={listHints}
            wrapped={wrapped}
            onUnwrap={babel?.onUnwrap}
            lexioWords={arcadeRound?.lexioWords}
            lexioTiers={arcadeRound?.lexioTiers}
        />
        {babel && input ? (
          <>
            <div className="babel-input-row">
              {/* (LEXIO, always on in BABEL: its bar in the field) */}
              {arcadeRound ? <LexioField round={arcadeRound}>{input}</LexioField> : input}
              <BabelStatusPills status={babel.status} />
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
      </div>
      {ownKeyboard ? (
        <LexioKeyboard
          letters={letters}
          disabled={inputOff}
          onLetter={(ch) => wordInputRef.current?.type(ch)}
          onBackspace={() => wordInputRef.current?.backspace()}
          onEnter={() => wordInputRef.current?.submit()}
        />
      ) : (
        isMobile &&
        players === "single" && <KeyboardReserve onActivate={() => wordInputRef.current?.focus()} />
      )}
    </>
  );
}
