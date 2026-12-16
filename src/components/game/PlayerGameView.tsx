import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { tryClimb } from "../../modes/babel/climbConfirm";
import { useTranslation } from "react-i18next";
import { useGiftHints } from "../../utils/giftHints";
import reloadIcon from "../../assets/reload.svg";
import { submitWord } from "../../services/multiplayer";
import Word from "../../types/Word";
import Difficulty from "../../types/Difficulty";
import Mechanics from "../../types/Mechanics";

const NO_MECHANICS: Mechanics = {
  fake: false,
  hidden: false,
  first: false,
  dark: false,
  still: false,
  mirrored: false,
};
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
import {
  autoKeyboard,
  keyboardFree,
  focusInputWithoutScroll,
} from "../../utils/mobileKeyboard";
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
  BabelCaptainStrip,
  BabelClimbButton,
  BabelItemsButton,
  BabelStatusPills,
  BabelWaitLock,
  useBabelNotice,
} from "../../atoms/BabelFloorBar";
import useBabelStore from "../../store/useBabelStore";

const SHOW_BOARD_KEY = "wos:player-show-board";

interface PlayerAttempt {
  word: string;
  status: "pending" | "correct" | "invalid" | "rejected" | "tip";
}

interface PlayerGameViewProps {
  /** The round is ending with its sign: the clock stays where it was */
  clockStopped?: boolean;
  showReconnectButton: boolean;
  connectionStatus: string;
  syncNow: () => void;
  isSyncing: boolean;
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
  showReconnectButton,
  connectionStatus,
  syncNow,
  isSyncing,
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
  // Every round: one board letter already placed in four words
  const hints = useGiftHints(
    board?.letters,
    words,
    arcadeRound?.hints ?? babel?.hints,
    board?.mechanics?.hidden ?? false,
    babel?.giftFactor ?? 1,
  );
  // Peaje: this screen's shared letters (on the host's own screen they
  // decide the points; elsewhere they don't count, the host scores)
  const hintedKey = babel ? [...new Set(hints.map((h) => h.word))].sort().join(",") : "";
  useEffect(() => {
    if (!babel) return;
    useBabelStore.setState({ hintedWords: hintedKey ? hintedKey.split(",") : [] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hintedKey]);
  const storeLevel = useGameStore((s) => s.level);
  const myName = useGameStore((s) => s.playerName);
  // Word list (with who guessed each word), can be hidden; the letters and
  // the timer are always shown. Remembered on this device for next games.
  const [showBoard, setShowBoard] = useState(
    () => localStorage.getItem(SHOW_BOARD_KEY) !== "0",
  );
  // Room without main screen: everyone always sees the board (no toggle)
  const boardLocked = localBoard !== undefined || board?.host_plays === true;
  const boardVisible = boardLocked || showBoard;
  const toggleBoard = () => {
    setShowBoard((prev) => {
      localStorage.setItem(SHOW_BOARD_KEY, prev ? "0" : "1");
      return !prev;
    });
  };
  const storeDifficulty = useGameStore((s) => s.gameDifficulty);
  const [playerAttempts, setPlayerAttempts] = useState<PlayerAttempt[]>([]);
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
  const inputRef = useRef<HTMLInputElement>(null);

  // Mobile app: take the focus at the start (Android opens the keyboard; on
  // iOS the round isn't started by this player's tap, so they tap the
  // input). In a browser tab never (see autoKeyboard). In a room the input
  // comes disabled until the round's clock arrives (a disabled input can't
  // take the focus): it takes it when it turns on, from the hidden input
  // that kept the keyboard up (the host's own tap on SUBIR)
  const inputOff = percentage === 0 && !babel?.status.calmReady;
  useEffect(() => {
    if (isMobile && autoKeyboard() && !inputOff && keyboardFree())
      inputRef.current?.focus({ preventScroll: true });
  }, [isMobile, inputOff]);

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
        <input
          data-fx-source
          ref={inputRef}
          type="text"
          className="mx-auto"
          placeholder={
            canClimb ? t("babel.keepGoingShort") : t("game.inputWord")
          }
          value={inputWord}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          // (BABEL, Prórroga: the clock at 0 isn't the end)
          disabled={inputOff}
          autoFocus={!isMobile}
          // Mobile: re-focusing after the keyboard was closed must not
          // shift the page
          onTouchEnd={isMobile ? focusInputWithoutScroll : undefined}
          enterKeyHint="send"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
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
      {babel && <BabelCaptainStrip />}
      <div
        className={`game__container game__container--player ${babel?.isBoss ? "is-boss" : ""} ${babel?.eliteRules ? "is-elite" : ""} ${babel?.blackout && !babel.blackoutTiles ? "is-blackout" : ""} ${babel?.hideWordLengths ? "is-fog" : ""} ${lightningPhase !== "none" ? `is-lightning-${lightningPhase}` : ""} ${arcadeRound?.mode ? "is-lexio-mode" : ""} ${arcadeRound?.mode?.super ? "is-lexio-super" : ""} ${arcadeRound?.mode?.tier === 3 ? "is-lexio-hyper" : ""}`}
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
                  darkTiles={babel?.blackoutTiles}
                  stolenTiles={babel?.stolenTiles}
                />
              </>
            ) : (
              <p className="txt-center">{t("game.waitingForHost")}</p>
            )}
          </div>
        </div>
        {boardVisible && (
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
            struckLetter={lightningPhase === "letter" ? lightningLetter : null}
            // (the whole list in the fog: no hint letters on its "?" tiles)
            hints={babel?.hideWordLengths ? undefined : babel?.openedGifts?.length ? [...hints, ...babel.openedGifts] : hints}
            wrapped={babel?.hideWordLengths ? undefined : babel?.wrapped}
            onUnwrap={babel?.onUnwrap}
            lexioWords={arcadeRound?.lexioWords}
            lexioTiers={arcadeRound?.lexioTiers}
          />
        )}
        <div className="h-section gap-xs player-actions">
          {!boardLocked && (
            <button
              type="button"
              className="btn btn--xs"
              onClick={toggleBoard}
              aria-pressed={showBoard}
            >
              {showBoard ? t("game.hideBoard") : t("game.showBoard")}
            </button>
          )}
          {showReconnectButton && (
            <button
              className={`btn btn--xs ml-auto ${connectionStatus !== "connected" ? "btn--lose" : ""}`}
              onClick={syncNow}
              disabled={isSyncing}
              title={
                connectionStatus !== "connected"
                  ? t("game.reconnect")
                  : t("common.updateState")
              }
            >
              <span className="sr-only">{t("game.reconnect")}</span>
              <img src={reloadIcon} alt="reload" className="player-selector" />
            </button>
          )}
        </div>
        {/* With the board visible, only the last attempt as feedback */}
        <div
          className={`attemptList ${boardVisible ? "attemptList--last" : ""}`}
        >
          {/* Board visible: the last word's row is always there (empty
              until the first word), so nothing moves when it appears */}
          {boardVisible && playerAttempts.length === 0 && (
            <h4
              className="attempt attempt--placeholder txt-center"
              aria-hidden="true"
            >
              {"\u00a0"}
            </h4>
          )}
          {(boardVisible ? playerAttempts.slice(0, 1) : playerAttempts).map(
            (it, idx) => (
              <h4
                key={`${idx}-${it.word}`}
                className={`attempt attempt--${it.status} ${it.status === "correct" ? "highlight" : it.status === "tip" ? "tip" : "dark"} txt-center`}
              >
                {it.word.toUpperCase()}
              </h4>
            ),
          )}
        </div>
        {/* Right above the device keyboard */}
        <div className={babel || onFinish || arcadeRound ? "babel-input-row" : "babel-input-plain"}>
          {arcadeRound ? <LexioField round={arcadeRound}>{input}</LexioField> : input}
          {babel && <BabelStatusPills status={babel.status} />}
          {babel && <BabelWaitLock until={lockedUntil} />}
          {onFinish && <ArcadeFinishButton onFinish={onFinish} />}
          {/* Phones, the captain: the items next to the input */}
          {babel && isMobileLayout && isCaptain && (
            <BabelItemsButton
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
      {isMobile && (
        <KeyboardReserve
          onActivate={() => inputRef.current?.focus({ preventScroll: true })}
        />
      )}
    </>
  );
}
