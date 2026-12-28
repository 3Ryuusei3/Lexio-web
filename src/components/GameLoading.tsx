import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import useCountdown from "../hooks/useCountdown";
import useRandomWords from "../hooks/useRandomWords";
import { advanceRoomToGame, withRetry } from "../services/multiplayer";
import { roomRealtime } from "../realtime/roomRealtime";
import useGameStore from "../store/useGameStore";
import useGameFields from "../store/useGameFields";
import useBabelStore from "../store/useBabelStore";
import { prepareSprint } from "../modes/sprint/controller";
import { MODE_SYMBOL } from "../atoms/modeSymbols";
import { BOSS_FLOOR, eliteTier } from "../modes/babel/floors";
import KeyboardReserve from "../atoms/KeyboardReserve";
import {
  autoKeyboard,
  keyboardPrimedByTap,
  primeKeyboardWithoutTap,
  primeMobileKeyboard,
  releaseMobileKeyboard,
} from "../utils/mobileKeyboard";
import useMobileUserAgent from "../hooks/useMobileUserAgent";


import { ArcadeIntro } from "./arcade/ArcadeBetween";
import BabelWelcome from "./babel/BabelWelcome";
import countdownMusic from "../assets/sounds/countdown.mp3";
import { playSound } from "../utils/sound";
import { useFreeExit } from "../utils/leaveToHome";

/**
 * INFINITO arcade, a solo game's level 1: its antesala first (the era and
 * its rules, the level, EMPEZAR), then the countdown with that same board.
 */
export default function GameLoading() {
  const gameMode = useGameStore((s) => s.gameMode);
  const players = useGameStore((s) => s.players);
  const level = useGameStore((s) => s.level);
  const withIntro = gameMode === "arcade" && players === "single" && level === 1;
  const [introDone, setIntroDone] = useState(!withIntro);
  // BABEL solo: its welcome, put up by startBabelRun
  const babelWelcome = useBabelStore((s) => s.welcome && !s.multi) && gameMode === "babel";
  // (on a solo welcome nothing is played yet: back leaves without asking)
  useFreeExit(players === "single" && (babelWelcome || !introDone));
  if (babelWelcome)
    return (
      <BabelWelcome
        onStart={() => {
          primeMobileKeyboard();
          useBabelStore.getState().patch({ welcome: false });
        }}
      />
    );
  if (!introDone)
    return (
      <ArcadeStartIntro
        onStart={() => {
          // Same tap opens the keyboard on iOS (see primeMobileKeyboard)
          primeMobileKeyboard();
          setIntroDone(true);
        }}
      />
    );
  return <Countdown keepWord={withIntro} />;
}

/** The antesala with level 1's board already picked (its letters shown) */
function ArcadeStartIntro({ onStart }: { onStart: () => void }) {
  const gameDifficulty = useGameStore((s) => s.gameDifficulty);
  useRandomWords(gameDifficulty);
  return <ArcadeIntro onStart={onStart} />;
}

/** keepWord: the board was picked already (the antesala before) */
function Countdown({ keepWord = false }: { keepWord?: boolean }) {
  const { t } = useTranslation();
  const {
    volume,
    role,
    players,
    roomCode,
    gameDifficulty,
    gameMode,
    level,
  } = useGameFields(
    "volume",
    "role",
    "players",
    "roomCode",
    "gameDifficulty",
    "gameMode",
    "level",
  );
  const floor = useBabelStore((s) => s.floor);
  const elite = useBabelStore((s) => s.elite);
  const bonusFloor = useBabelStore((s) => s.bonusFloor);
  // What starts: its level or floor (the mode is on the sign over it)
  const title =
    gameMode === "babel"
      ? bonusFloor
        ? t("game.startsIn.golden")
        : floor >= BOSS_FLOOR
          ? t("game.startsIn.boss")
          : elite
            ? t("game.startsIn.elite", { floor, rank: t(`babel.rank.${eliteTier(floor)}`) })
            : t("game.startsIn.floor", { floor })
      : gameMode === "infinite" || gameMode === "arcade"
        ? t("game.startsIn.level", { level })
        : t("game.startsIn.plain");
  // Before the 3: the mode's tile (its symbol, in its colour)
  const modeSymbol = MODE_SYMBOL[gameMode];
  const isMobile = useMobileUserAgent();
  // FIESTA: the roulette comes next, nothing to type yet. The countdown has
  // the whole screen and each game opens the keyboard when it needs it
  const typesNext = isMobile && gameMode !== "fiesta";
  const audioRef = useRef<HTMLAudioElement | null>(null);
  // En multiplayer, la palabra ya está establecida por GameRoom o GameLobby
  // Solo generar palabra en singleplayer
  // (SPRINT picks its own boards, see below)
  useRandomWords(gameDifficulty, players === "multi" || keepWord || gameMode === "sprint");
  useEffect(() => {
    if (gameMode === "sprint" && players === "single") void prepareSprint("solo");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The countdown's sound starts with the 3 (its beeps follow the numbers)
  useEffect(() => {
    audioRef.current = new Audio(countdownMusic);
    audioRef.current.volume =
      players === "multi" && role === "player" ? 0 : volume;
    audioRef.current.preload = "auto";
    return () => {
      audioRef.current?.pause();
      if (audioRef.current) audioRef.current.currentTime = 0;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const step = useCountdown(() => playSound(audioRef.current));

  // Phones whose tap didn't start the round (room players): the keyboard
  // too, ready for the board (Android opens it now; iOS on any tap here)
  // iOS only opens it inside a tap of this person (a click made by code
  // doesn't count): whoever didn't tap to start gets a «¡LISTO!» to tap
  // during the countdown, and the keyboard is up when the board comes
  const [needsTap, setNeedsTap] = useState(
    () => typesNext && autoKeyboard() && !keyboardPrimedByTap(),
  );
  useEffect(() => {
    if (typesNext) primeKeyboardWithoutTap();
    // (still up from the room, e.g. from writing the name)
    else if (isMobile) releaseMobileKeyboard();
  }, [isMobile, typesNext]);
  const readyTap = () => {
    primeMobileKeyboard();
    setNeedsTap(false);
  };


  // Fin de la cuenta atrás en multijugador
  const countdownDone = step === 0;
  useEffect(() => {
    if (!countdownDone || players !== "multi" || !roomCode) return;

    // "¡YA!" stays a moment for everyone before the game
    const hostTimer =
      role === "host"
        ? setTimeout(() => {
            // El host pasa la sala a 'game' (con reintentos si falla la red)
            void withRetry(() => advanceRoomToGame(roomCode)).then(() =>
              roomRealtime.resync(),
            );
          }, 600)
        : null;

    // Si el evento 'game' no llega, lo preguntamos al servidor.
    // (useRoomSync cambia de pantalla en cuanto el estado sea 'game')
    const interval = setInterval(() => {
      void roomRealtime.resync();
    }, 1500);
    return () => {
      clearInterval(interval);
      if (hostTimer) clearTimeout(hostTimer);
    };
  }, [countdownDone, players, role, roomCode]);

  useEffect(() => {
    if (audioRef.current) {
      const effectiveVolume =
        players === "multi" && role === "player" ? 0 : volume;
      audioRef.current.volume = effectiveVolume;
    }
  }, [volume, players, role]);

  const go = step === 0;
  const label =
    step === null ? (modeSymbol ? "mode" : null) : go ? t("game.start") : String(step);
  const face = (l: string) => (l === "mode" ? modeSymbol : l);
  // The number going away while the next one comes in
  const [leaving, setLeaving] = useState<string | null>(null);
  const shownRef = useRef<string | null>(null);
  useEffect(() => {
    if (shownRef.current) setLeaving(shownRef.current);
    shownRef.current = label;
    const id = setTimeout(() => setLeaving(null), 350);
    return () => clearTimeout(id);
  }, [label]);

  return (
    <>
      <div
        className={`game__container game__container--loading countdown--${gameMode}`}
        onClick={typesNext ? () => primeMobileKeyboard() : undefined}
      >
        {/* The mode's sign, where the round's ones come next (on the box's
            edge; phones: under the logo) */}
        <h1 className="screen-ribbon countdown-sign">
          {modeSymbol}
          {t(`modes.${gameMode}`, { defaultValue: gameMode.toUpperCase() })}
        </h1>
        <h2 className="highlight">{title}</h2>
        {/* Each number pops in on a fresh tile (the key restarts the
            animation) with a ring that spreads out; "¡YA!" in green with
            sparks */}
        <div className="loading__container countdown" role="timer">
          <div className="countdown__stack" aria-hidden="true">
            <span />
            <span />
          </div>
          {leaving && (
            <div
              key={`out-${leaving}`}
              className={`countdown__tile is-out ${leaving === "mode" ? "is-mode" : ""}`}
              aria-hidden="true"
            >
              <span>{face(leaving)}</span>
            </div>
          )}
          {label && (
            <>
              {label !== "mode" && (
                <span
                  key={`ring-${label}`}
                  className={`countdown__ring ${go ? "is-go" : ""}`}
                  aria-hidden="true"
                />
              )}
              <div
                key={label}
                className={`countdown__tile ${go ? "is-go" : ""} ${label === "mode" ? "is-mode" : ""}`}
                aria-hidden={label === "mode" ? true : undefined}
              >
                <span>{face(label)}</span>
              </div>
            </>
          )}
          {go &&
            Array.from({ length: 12 }, (_, i) => (
              <span
                key={i}
                className="countdown__spark"
                style={{ "--i": i } as React.CSSProperties}
                aria-hidden="true"
              />
            ))}
        </div>
      </div>
      {/* Mobile: the keyboard may already be open (started with a tap) */}
      {needsTap && (
        <button type="button" className="btn btn--win countdown-ready" onClick={readyTap}>
          {t("game.readyKeyboard")}
        </button>
      )}
      {typesNext && <KeyboardReserve onActivate={() => primeMobileKeyboard()} />}
    </>
  );
}
