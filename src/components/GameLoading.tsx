import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

import useCountdown from "../hooks/useCountdown";
import useRandomWords from "../hooks/useRandomWords";
import { advanceRoomToGame, withRetry } from "../services/multiplayer";
import { roomRealtime } from "../realtime/roomRealtime";
import useGameStore from "../store/useGameStore";
import KeyboardReserve from "../atoms/KeyboardReserve";
import useMobileUserAgent from "../hooks/useMobileUserAgent";

import countdownMusic from "../assets/countdown.mp3";
import { playSound } from "../utils/sound";

export default function GameLoading() {
  const { t } = useTranslation();
  const { volume, role, players, roomCode, gameDifficulty } = useGameStore();
  const countdown = useCountdown();
  const isMobile = useMobileUserAgent();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);
  // En multiplayer, la palabra ya está establecida por GameRoom o GameLobby
  // Solo generar palabra en singleplayer
  useRandomWords(gameDifficulty, players === "multi");

  useEffect(() => {
    if (!audioRef.current) {
      audioRef.current = new Audio(countdownMusic);
      const effectiveVolume =
        players === "multi" && role === "player" ? 0 : volume;
      audioRef.current.volume = effectiveVolume;

      timeoutRef.current = setTimeout(() => {
        playSound(audioRef.current);
      }, 100);
    }

    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
    };
  }, [volume]);

  // Fin de la cuenta atrás en multijugador
  const countdownDone = countdown <= 0;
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

  const go = countdown <= 0;
  const label = go ? t("game.start") : String(Math.ceil(countdown));

  return (
    <>
      <div className="game__container game__container--loading">
        <h2 className="highlight">{t("game.gameStartsIn")}</h2>
        {/* Each number pops in on a fresh tile (the key restarts the
            animation) with a ring that spreads out; "¡YA!" in green with
            sparks */}
        <div className="loading__container countdown" role="timer">
          <div className="countdown__stack" aria-hidden="true">
            <span />
            <span />
          </div>
          <span
            key={`ring-${label}`}
            className={`countdown__ring ${go ? "is-go" : ""}`}
            aria-hidden="true"
          />
          <div key={label} className={`countdown__tile ${go ? "is-go" : ""}`}>
            <span>{label}</span>
          </div>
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
      {isMobile && <KeyboardReserve />}
    </>
  );
}
