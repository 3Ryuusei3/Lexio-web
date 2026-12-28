import BabelBat from "../../atoms/BabelBat";
import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { NO_MECHANICS } from "../../constant/noMechanics";
import { tryClimb } from "../../modes/babel/climbConfirm";
import { useTranslation } from "react-i18next";
import { useGiftHints, type GiftHint } from "../../utils/giftHints";
import { hintShare, useGroupSize } from "../../modes/groupGoal";
import useBabelListHints from "../../modes/babel/useBabelListHints";
import { submitWord } from "../../services/multiplayer";
import Word from "../../types/Word";
import Difficulty from "../../types/Difficulty";

import GameHud from "../../atoms/GameHud";
import WarningMessage from "../../atoms/WarningMessage";
import SelectedWord from "../../atoms/SelectedWord";
import KeyboardReserve from "../../atoms/KeyboardReserve";
import GameSound from "../../atoms/GameSound";
import FullscreenButton from "../../atoms/FullscreenButton";
import useMobileLayout from "../../hooks/useMobileLayout";
import WordList from "../../atoms/WordList";
import useLightning from "../../hooks/useLightning";
import { ArcadeFinishButton, LexioField, LexioRibbon } from "./HostGameView";
import useRootClass from "../../hooks/useRootClass";
import type { ArcadeHudInfo } from "../../atoms/GameHud";
import type { ArcadeRoundState } from "../../hooks/useArcadeRound";
import useMobileUserAgent from "../../hooks/useMobileUserAgent";
import WordInput, { type WordInputHandle } from "../../atoms/WordInput";
import useGameStore from "../../store/useGameStore";
import {
  useRoomRealtimeStore,
  type RtBoard,
} from "../../realtime/roomRealtime";
import { RUNNING_OUT_OF_TIME_PERCENTAGE } from "../../constant";
import type { BabelFloorState } from "../../modes/babel/useBabelFloor";
import { computeEffects } from "../../modes/babel/cards";
import { amCaptain, sendBabelAction } from "../../modes/babel/room";
import {
  BabelBossRibbon,
  BabelEliteRibbon,
  BabelItemButtons,
  BabelClimbButton,
  BabelItemsButton,
  BabelStatusPills,
  BabelWaitLock,
  useBabelNotice,
} from "../../atoms/BabelFloorBar";
import useBabelStore from "../../store/useBabelStore";

interface PlayerAttempt {
  word: string;
  status: "pending" | "correct" | "invalid" | "rejected" | "tip";
}

interface PlayerGameViewProps {
  /** The round is ending with its sign: the clock stays where it was */
  clockStopped?: boolean;
  inputWord: string;
  handleChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  clearInput: () => void;
  possibleWords: string[];
  words: Word[];
  playerId: number | null;
  roomCode: string;
  markWordGuessed: (word: string) => void;
  percentage: number;
  timeLeft: number;
  startedAt: number;
  durationMs: number;
  correctWordsPoints: () => number;
  goalPoints: number;
  /** Host playing too: its own letters (it doesn't receive its broadcast) */
  localBoard?: RtBoard | null;
  /** The host's own phone: its gift letter and hints, from GameScreen */
  hints?: GiftHint[];
  /** BABEL room: the shared floor (HUD, boss, captain's powers) */
  babel?: BabelFloorState;
  /** INFINITO arcade, the host that plays: ends the round (TERMINAR) */
  onFinish?: () => void;
  /** INFINITO arcade: lives, streak, era (the HUD) */
  arcade?: ArcadeHudInfo;
  /** INFINITO arcade: the room's LEXIO bar, MODO LEXIO, hint letters */
  arcadeRound?: ArcadeRoundState;
}

export default function PlayerGameView({
  clockStopped,
  inputWord,
  handleChange,
  clearInput,
  possibleWords,
  words,
  playerId,
  roomCode,
  markWordGuessed,
  percentage,
  timeLeft,
  startedAt,
  durationMs,
  correctWordsPoints,
  goalPoints,
  localBoard,
  hints: hostHints,
  babel,
  onFinish,
  arcade,
  arcadeRound,
}: PlayerGameViewProps) {
  const { t } = useTranslation();
  const isMobile = useMobileUserAgent();
  // Mobile layout: "back" next to the level box (top row); desktop: the
  // panel's top-left corner
  const isMobileLayout = useMobileLayout();
  // Letras exactamente como las ve el host (llegan por Realtime)
  const rtBoard = useRoomRealtimeStore((s) => s.board);
  const board = localBoard !== undefined ? localBoard : rtBoard;
  // Every round: one board letter already placed in some words (the host's
  // own phone gets them from GameScreen, the ones that score)
  // (INFINITO: fewer words show it the more people play, as the host's)
  const groupPlayers = useGroupSize();
  const isArcadeRoom = useGameStore((s) => s.gameMode === "arcade");
  const ownHints = useGiftHints(
    hostHints ? undefined : board?.letters,
    words,
    arcadeRound?.hints ?? babel?.hints,
    board?.mechanics?.hidden ?? false,
    babel?.giftFactor ?? (isArcadeRoom ? hintShare(groupPlayers) : 1),
  );
  const hints = hostHints ?? ownHints;
  const { listHints, wrapped } = useBabelListHints(babel, hints);
  const storeLevel = useGameStore((s) => s.level);
  const myName = useGameStore((s) => s.playerName);
  const storeDifficulty = useGameStore((s) => s.gameDifficulty);
  const [playerAttempts, setPlayerAttempts] = useState<PlayerAttempt[]>([]);
  const lastAttempt = playerAttempts[0];
  const foundWords = useMemo(() => words.filter((w) => w.guessed).map((w) => w.word), [words]);
  // BABEL: the captain uses the powers (climb, congelar); the boss El
  // Silenciador makes everyone wait between words
  useBabelNotice();
  // MODO LEXIO: the page turns into moving stripes (html.lexio-mode)
  useRootClass("lexio-mode", !!arcadeRound?.mode);
  useRootClass("lexio-super", !!arcadeRound?.mode?.super);
  useRootClass("lexio-hyper", arcadeRound?.mode?.tier === 3);
  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;
  const arcadeRoundRef = useRef(arcadeRound);
  arcadeRoundRef.current = arcadeRound;
  const captainId = useBabelStore((s) => s.captainId);
  const floor = useBabelStore((s) => s.floor);
  // BABEL, Tormenta with Tijeras: fewer lightning strikes
  const babelCards = useBabelStore((s) => s.cards);
  const hasBabel = !!babel;
  const babelStrikes = useMemo(
    () => (hasBabel ? computeEffects(babelCards).lightningStrikes : 3),
    [hasBabel, babelCards],
  );
  const isCaptain = !!babel && captainId !== null && captainId === playerId;
  const canClimb = isCaptain && !!babel?.canClimb;
  const cooldownMs = babel?.rules?.cooldownMs ?? 0;
  const nextWordAtRef = useRef(0);
  // El Silenciador: until when sending is locked (shown over the input)
  const [lockedUntil, setLockedUntil] = useState(0);
  const inputWordRef = useRef(inputWord);
  const inputRef = useRef<WordInputHandle>(null);

  useEffect(() => {
    inputWordRef.current = inputWord;
  }, [inputWord]);

  const submitCurrentWord = useCallback(
    async (snapshot?: string) => {
      const raw = (snapshot ?? inputWordRef.current).trim();
      if (raw === "") {
        // Captain, goal reached: Enter on an empty field climbs
        if (canClimb && amCaptain())
          tryClimb(() => sendBabelAction({ type: "climb" }));
        // INFINITO, the host that plays: Enter on the empty field ends it
        else onFinishRef.current?.();
        return;
      }
      if (cooldownMs) {
        if (Date.now() < nextWordAtRef.current) return;
        nextWordAtRef.current = Date.now() + cooldownMs;
        setLockedUntil(nextWordAtRef.current);
      }
      const attempt = raw.toLowerCase();
      if (attempt.length < 4) {
        clearInput();
        return;
      }
      const isValid = possibleWords.includes(attempt);
      const localWord = attempt;
      clearInput();
      // BABEL, Ladrón: a covered word written again comes back (the host
      // uncovers it for everyone; it is already found in the database)
      if (
        babel &&
        isValid &&
        useBabelStore.getState().stolenWords.includes(localWord)
      ) {
        sendBabelAction({ type: "recover", word: localWord });
        setPlayerAttempts((prev) => [
          { word: localWord, status: "correct" },
          ...prev,
        ]);
        return;
      }
      const alreadySolvedGlobally = words.some(
        (w) => w.word === localWord && w.guessed,
      );
      if (alreadySolvedGlobally) {
        setPlayerAttempts((prev) => [
          { word: localWord, status: "tip" },
          ...prev,
        ]);
        return;
      }

      if (!isValid) {
        setPlayerAttempts((prev) => [
          { word: localWord, status: "invalid" },
          ...prev,
        ]);
        // BABEL: wrong words count for everyone (cards, boss, no errors)
        if (babel) sendBabelAction({ type: "wrong" });
        // INFINITO (CRISTAL): the room's clock loses seconds
        arcadeRoundRef.current?.wrongWord();
      } else if (isValid && playerId && roomCode) {
        setPlayerAttempts((prev) => [
          { word: localWord, status: "pending" },
          ...prev,
        ]);
        const { data, error } = await submitWord(
          roomCode,
          playerId,
          localWord,
          true,
        );
        if (!error && data && data.status === "correct") {
          setPlayerAttempts((prev) =>
            prev.map((it) =>
              it.word === localWord ? { ...it, status: "correct" } : it,
            ),
          );
          markWordGuessed(localWord);
        } else {
          setPlayerAttempts((prev) =>
            prev.map((it) =>
              it.word === localWord ? { ...it, status: "rejected" } : it,
            ),
          );
        }
      }
    },
    [
      clearInput,
      markWordGuessed,
      playerId,
      possibleWords,
      roomCode,
      words,
      babel,
      canClimb,
      cooldownMs,
    ],
  );

  // RELÁMPAGO (the host's board says which letter): the same strikes here
  const lightningLetter = board?.letters.find((l) => l.isLightning)?.letter ?? null;
  const lightningPhase = useLightning(
    !!board?.mechanics.lightning &&
      !!lightningLetter &&
      percentage > (board?.show_letters_percentage ?? 0) &&
      percentage > 0,
    startedAt,
    durationMs * (1 - (board?.show_letters_percentage ?? 0) / 100),
    babelStrikes,
  );

  const handleKeyDown = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      const snap = (e.currentTarget as HTMLInputElement).value;
      await submitCurrentWord(snap);
    }
  };

  const input = (
    <WordInput
      ref={inputRef}
      className="mx-auto"
      inputWord={inputWord}
      handleChange={handleChange}
      handleKeyDown={handleKeyDown}
      possibleWords={possibleWords}
      correctWords={foundWords}
      // (phones are silent: their feedback is the last attempt, below. A
      // computer: the field shakes, with a sound only on the host's)
      feedback={!isMobileLayout}
      quiet={!localBoard}
      percentage={percentage}
      // (BABEL, Prórroga: the clock at 0 isn't the end)
      disabled={percentage === 0 && !babel?.status.calmReady}
      placeholder={canClimb ? t("babel.keepGoingShort") : t("game.inputWord")}
    />
  );

  return (
    <>
      <GameHud
        clockStopped={clockStopped}
        words={words}
        correctWordsPoints={correctWordsPoints}
        goalPoints={goalPoints}
        level={board?.level ?? storeLevel}
        gameDifficulty={(board?.difficulty as Difficulty) ?? storeDifficulty}
        timeLeft={timeLeft}
        startedAt={startedAt}
        durationMs={durationMs}
        percentage={percentage}
        RUNNING_OUT_OF_TIME_PERCENTAGE={RUNNING_OUT_OF_TIME_PERCENTAGE}
        SHOW_LETTERS_PERCENTAGE={board?.show_letters_percentage ?? 0}
        revealMark={!!board && Object.values(board.mechanics).some(Boolean)}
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
        className={`game__container game__container--player ${babel?.isBoss ? "is-boss" : ""} ${babel?.eliteRules ? "is-elite" : ""} ${babel?.hideWordLengths ? "is-fog" : ""} ${lightningPhase !== "none" ? `is-lightning-${lightningPhase}` : ""} ${arcadeRound?.mode ? "is-lexio-mode" : ""} ${arcadeRound?.mode?.super ? "is-lexio-super" : ""} ${arcadeRound?.mode?.tier === 3 ? "is-lexio-hyper" : ""}`}
        // Mobile: tapping the board must not close the device keyboard
        onMouseDown={
          isMobile
            ? (e) => {
                if (!(e.target instanceof HTMLInputElement)) e.preventDefault();
              }
            : undefined
        }
      >
        {/* Host that plays, on a phone: sound in the board's corner */}
        {babel && <BabelBossRibbon babel={babel} />}
        {babel && <BabelEliteRibbon babel={babel} />}
        {babel?.bat && <BabelBat stage={babel.bat.stage} level={babel.isBoss ? 2 : 0} />}
        {arcadeRound && <LexioRibbon round={arcadeRound} />}
        <div className="game__header">
          <div className="v-section">
            {board ? (
              <>
                <WarningMessage gameMechanics={board.mechanics} />
                <SelectedWord
                  shuffledWordObject={board.letters}
                  percentage={percentage}
                  gameMechanics={board.mechanics}
                  SHOW_LETTERS_PERCENTAGE={board.show_letters_percentage}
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
        {/* Always there: it is what everybody plays with (hints, presents) */}
        <WordList
          words={words}
          playerName={myName}
          percentage={percentage}
          gameMechanics={board?.mechanics ?? NO_MECHANICS}
          SHOW_LETTERS_PERCENTAGE={board?.show_letters_percentage ?? 0}
          revealedWords={babel?.revealedWords}
          hintWord={babel?.hintWord}
          hintLetters={babel?.hintLetters}
          minScoringLength={babel?.look.minScoringLength}
          bonusShort={babel?.look.bonusShort}
          bonusLong={babel?.look.bonusLong}
          fogColumns={babel?.fogColumns}
            offLengths={babel?.guard?.lengths}
            upsideWords={babel?.upsideWords}
          struckLetter={lightningPhase === "letter" ? lightningLetter : null}
          // (the whole list in the fog: no hint letters on its "?" tiles)
          hints={listHints}
          wrapped={wrapped}
          onUnwrap={babel?.onUnwrap}
          lexioWords={arcadeRound?.lexioWords}
          lexioTiers={arcadeRound?.lexioTiers}
        />
        {/* Phones: only the last attempt, as feedback. (A computer: the field
            itself says it, as alone; asked for by the user) */}
        {isMobileLayout && (
          <div className="attemptList attemptList--last">
            {/* (its row is always there, empty until the first word, so
                nothing moves when it appears) */}
            {lastAttempt ? (
              <h4
                className={`attempt attempt--${lastAttempt.status} ${lastAttempt.status === "correct" ? "highlight" : lastAttempt.status === "tip" ? "tip" : "dark"} txt-center`}
              >
                {lastAttempt.word.toUpperCase()}
              </h4>
            ) : (
              <h4 className="attempt attempt--placeholder txt-center" aria-hidden="true">
                {"\u00a0"}
              </h4>
            )}
          </div>
        )}
        {/* Right above the device keyboard */}
        <div className={babel || onFinish || arcadeRound ? "babel-input-row" : "babel-input-plain"}>
          {arcadeRound ? <LexioField round={arcadeRound}>{input}</LexioField> : input}
          {babel && <BabelStatusPills status={babel.status} guard={babel.guard} growWarn={babel.growWarn} bat={babel.bat} />}
          {babel && <BabelWaitLock until={lockedUntil} />}
          {onFinish && <ArcadeFinishButton onFinish={onFinish} />}
          {/* Phones, the captain: the items next to the input */}
          {babel && isMobileLayout && isCaptain && (
            <BabelItemsButton
              onFreeze={() => sendBabelAction({ type: "freeze" })}
              onReveal={() => sendBabelAction({ type: "reveal" })}
            />
          )}
          {babel && !isMobileLayout && isCaptain && (
            <BabelItemButtons
              freezes={babel.freezes}
              magnifiers={babel.magnifiers}
              onFreeze={() => sendBabelAction({ type: "freeze" })}
              onReveal={() => sendBabelAction({ type: "reveal" })}
            />
          )}
          {canClimb && (
            <BabelClimbButton
              isBoss={!!babel?.isBoss}
              floor={floor}
              onClimb={() => sendBabelAction({ type: "climb" })}
            />
          )}
        </div>
      </div>
      {/* (by the layout, not the device: see HostGameView) */}
      {isMobileLayout && (
        <KeyboardReserve
          onActivate={() => inputRef.current?.focus()}
        />
      )}
    </>
  );
}
