import { useEffect, useRef } from "react";

import useGameStore from "../store/useGameStore";
import useLanguageWords from "./useLanguageWords";
import {
  roomRealtime,
  useRoomRealtimeStore,
} from "../realtime/roomRealtime";
import {
  clearLateJoin,
  clearRoomSession,
  loadRoomSession,
  markRoomLeft,
  noteRoomSession,
} from "../realtime/roomSession";
import { useRoomLeaderHost } from "../realtime/roomLeader";
import { useModeCaptain } from "./useRoomCaptain";
import useHostPlays from "./useHostPlays";
import { leaveRoom } from "../services/multiplayer";
import { FIESTA_MAX_PLAYERS } from "../store/useFiestaStore";
import { answerRoomTabs } from "../realtime/roomTabs";
import { forgetRoom } from "../store/useRejoinStore";
import i18n from "../i18n/config";
import { getPlayLanguage, getRoomLanguage, setRoomLanguage } from "../i18n/playLanguage";
import { countLetters, canFormWord } from "../utils";
import { showToast } from "../atoms/Toast";
import { isGameModeId } from "../modes";
import Difficulty from "../types/Difficulty";
import { rememberBoard } from "../utils/recentWords";
import { buildLastLevelWords } from "../realtime/roundEnd";
import { resetRun } from "../utils/resetRun";
import { navigate } from "../utils/navigation";

const FINALIZE_SYNC_TIMEOUT_MS = 2500;

export function computePossibleWords(word: string, dictionary: string[]) {
  const lettersCount = countLetters(word);
  return dictionary
    .filter((w) => w.length >= 4 && w.length <= 9)
    .filter((w) => canFormWord(countLetters(w), lettersCount))
    .sort((a, b) => a.length - b.length || a.localeCompare(b));
}


/** The run, and the round's word too */
export function resetProgress() {
  resetRun();
  const s = useGameStore.getState();
  s.setRandomWord("");
  s.setPossibleWords([]);
  s.setHiddenLetterIndex(0);
}

/** The room is over for this device (gone, closed, taken out): the home */
function outOfRoom(code: string) {
  forgetRoom(code);
  markRoomLeft(code);
  resetProgress();
  const s = useGameStore.getState();
  s.setExitConfirmOpen(false);
  s.setRole(null);
  s.setRoomId(null);
  s.setPlayerId(null);
  s.setRoomCode("");
  s.setPlayers("single");
  s.setMode("start");
  navigate("/", { replace: true });
}

/**
 * Montado una sola vez (GamePage). Mantiene la conexión a la sala y aplica
 * el estado del servidor a la app:
 *  - prepara la palabra/posibles palabras de cada ronda
 *  - cambia de pantalla (loading / game / lobby / lost)
 *  - redirige a la nueva sala cuando el host crea una revancha
 *
 * Es idempotente: si se pierde un evento, el siguiente snapshot lleva al
 * mismo resultado.
 */
export default function useRoomSync() {
  const players = useGameStore((s) => s.players);
  const role = useGameStore((s) => s.role);
  const roomCode = useGameStore((s) => s.roomCode);
  const roomId = useGameStore((s) => s.roomId);
  const playerId = useGameStore((s) => s.playerId);
  const gameDifficulty = useGameStore((s) => s.gameDifficulty);
  const { words } = useLanguageWords(gameDifficulty);

  const room = useRoomRealtimeStore((s) => s.room);
  const round = useRoomRealtimeStore((s) => s.round);
  const rtPlayers = useRoomRealtimeStore((s) => s.players);
  const lastSyncAt = useRoomRealtimeStore((s) => s.lastSyncAt);
  const notFound = useRoomRealtimeStore((s) => s.notFound);

  const appliedKeyRef = useRef("");
  const preparedRoundRef = useRef<number | null>(null);
  const redirectedRef = useRef<string | null>(null);
  // Room whose language notice was already shown (once per room)
  const noticedLanguageRef = useRef<string | null>(null);
  // Out of a room: the game's language is the player's own again
  useEffect(() => {
    if (players !== "multi" || !roomCode) setRoomLanguage(null);
  }, [players, roomCode]);

  // 1. Conexión a la sala
  useEffect(() => {
    if (players === "multi" && roomCode && roomId && playerId && role) {
      roomRealtime.join({
        code: roomCode,
        role,
        playerId,
        name: useGameStore.getState().playerName,
        hostPlays: role === "host" && useGameStore.getState().hostPlays,
      });
    } else {
      roomRealtime.leave();
    }
    appliedKeyRef.current = "";
    preparedRoundRef.current = null;
  }, [players, roomCode, roomId, playerId, role]);

  useEffect(() => () => roomRealtime.leave(), []);

  // Who leads the room: the host says it, and does what they ask for
  useRoomLeaderHost(useModeCaptain());
  const leaderId = useRoomRealtimeStore((s) => s.leaderId);
  const leaderBefore = useRef<number | null>(null);
  useEffect(() => {
    const before = leaderBefore.current;
    leaderBefore.current = leaderId;
    if (role !== "player" || before === null || before === leaderId || leaderId !== playerId) return;
    // (in the waiting room the crown and its start button say it already, and
    // the notice would be over the button)
    const { gameMode, mode } = useGameStore.getState();
    if (gameMode !== "babel" && mode !== "room") showToast(i18n.t("room.nowHost"), "info", 4000);
  }, [leaderId, role, playerId]);

  // The other tabs of this browser don't offer (nor close) the room this one
  // is in; and what the home needs to offer it if the app closes
  const inRoom = players === "multi" && !!roomCode && !!roomId && !!playerId && !!role;
  useEffect(() => {
    if (inRoom) return answerRoomTabs(roomCode);
  }, [inRoom, roomCode]);
  const hostPlays = useGameStore((s) => s.hostPlays);
  const roomMode = room?.code === roomCode ? room.game_mode : null;
  useEffect(() => {
    if (!inRoom || !roomMode) return;
    noteRoomSession(roomCode, {
      gameMode: roomMode,
      hostPlays: role === "host" ? hostPlays : undefined,
    });
  }, [inRoom, roomCode, roomMode, role, hostPlays]);

  // The host closed it (or nothing happened in it for hours)
  const closed = inRoom && room?.code === roomCode && room.state === "closed";
  useEffect(() => {
    if (!closed) return;
    outOfRoom(roomCode);
    showToast(i18n.t(role === "player" ? "room.closed" : "room.errors.gone"), "warning", 5000);
  }, [closed, roomCode, role]);

  // Host restored after a reload, but the room is gone -> start screen
  useEffect(() => {
    if (players !== "multi" || role !== "host" || !notFound || !roomCode) return;
    outOfRoom(roomCode);
    showToast(i18n.t("room.errors.gone"), "warning", 4000);
  }, [notFound, players, role, roomCode]);

  // Seen in the room's list: if it then disappears, the host took this
  // player out (leaving is this player's own doing: it's gone by then)
  const wasInRoomRef = useRef<number | null>(null);
  useEffect(() => {
    if (playerId && rtPlayers.some((p) => p.id === playerId)) wasInRoomRef.current = playerId;
  }, [rtPlayers, playerId]);
  useEffect(() => {
    if (players !== "multi" || role !== "player" || !playerId || !roomCode) return;
    if (wasInRoomRef.current !== playerId || notFound) return;
    if (lastSyncAt === 0 || rtPlayers.some((p) => p.id === playerId)) return;
    outOfRoom(roomCode);
    showToast(i18n.t("room.kicked"), "warning", 5000);
  }, [notFound, lastSyncAt, rtPlayers, players, role, playerId, roomCode]);

  // FIESTA is for so many: whoever comes in after them goes out again, told
  // why (looked at once, as they come in: the rest stay whoever comes back)
  const hostPlaysToo = useHostPlays();
  const presenceReady = useRoomRealtimeStore((s) => s.presenceReady);
  const fitsRef = useRef<number | null>(null);
  useEffect(() => {
    if (players !== "multi" || role !== "player" || !playerId || room?.game_mode !== "fiesta") return;
    if (!presenceReady || fitsRef.current === playerId) return;
    const at = rtPlayers.filter((p) => hostPlaysToo || p.role !== "host").findIndex((p) => p.id === playerId);
    if (at < 0) return;
    fitsRef.current = playerId;
    if (at < FIESTA_MAX_PLAYERS) return;
    void leaveRoom(roomCode, playerId);
    outOfRoom(roomCode);
    showToast(i18n.t("room.errors.full", { n: FIESTA_MAX_PLAYERS }), "warning", 6000);
  }, [players, role, playerId, roomCode, room?.game_mode, rtPlayers, presenceReady, hostPlaysToo]);

  // Sesión restaurada que el servidor ya no reconoce -> volver a unirse
  useEffect(() => {
    if (players !== "multi" || role !== "player" || !playerId || !roomCode) return;
    // (taken out by the host: the effect above)
    if (wasInRoomRef.current === playerId) return;
    const unknownPlayer =
      lastSyncAt > 0 && !rtPlayers.some((p) => p.id === playerId);
    if (!notFound && !unknownPlayer) return;
    clearRoomSession(roomCode);
    const s = useGameStore.getState();
    s.setRoomId(null);
    s.setPlayerId(null);
    s.setRole(null);
    s.setMode("room");
    showToast(
      notFound
        ? i18n.t("room.errors.gone")
        : i18n.t("room.errors.sessionLost"),
      "warning",
      4000,
    );
  }, [notFound, lastSyncAt, rtPlayers, players, role, playerId, roomCode]);

  // 2. Estado del servidor -> app
  useEffect(() => {
    if (!room || room.code !== roomCode || players !== "multi") return;
    const store = useGameStore.getState();

    // Revancha: el host ha creado una sala nueva
    if (room.new_room_code && store.role === "player") {
      if (redirectedRef.current === room.new_room_code) return;
      redirectedRef.current = room.new_room_code;
      const newCode = room.new_room_code;
      showToast(i18n.t("room.errors.hostNewRoom"), "info", 3000);
      resetProgress();
      store.setMode("room");
      store.setRoomCode(newCode);
      store.setRoomId(null);
      store.setPlayerId(null);
      setTimeout(() => navigate(`/game?id=${newCode}`), 1000);
      return;
    }

    // The room's game mode (infinite / BABEL): the levels depend on it
    if (
      room.game_mode &&
      isGameModeId(room.game_mode) &&
      room.game_mode !== store.gameMode
    ) {
      store.setGameMode(room.game_mode);
    }

    // The room's language: players play with its words (dictionary, letters,
    // points) and keep reading everything in their own; told once if it isn't
    // theirs. The words change with it, so this runs again. (The host too:
    // it may have picked another language for the room, also after a reload;
    // no notice, it chose it.)
    const roomLanguage = room.language === "en" ? "en" : "es";
    if (roomLanguage !== getRoomLanguage()) {
      const before = getPlayLanguage();
      if (
        store.role === "player" &&
        roomLanguage !== i18n.language &&
        noticedLanguageRef.current !== room.code
      ) {
        noticedLanguageRef.current = room.code;
        showToast(i18n.t(`room.languageNotice.${roomLanguage}`), "info", 7000);
      }
      setRoomLanguage(roomLanguage);
      if (before !== roomLanguage) return;
    }

    // Dificultad de la sala (el diccionario depende de ella)
    if (
      room.difficulty &&
      room.difficulty !== "daily" &&
      room.difficulty !== store.gameDifficulty
    ) {
      store.setGameDifficulty(room.difficulty as Difficulty);
      return; // esperamos al diccionario de la nueva dificultad
    }

    // Palabra de la ronda activa
    const active = room.state === "loading" || room.state === "game";
    if (active && round && room.current_word && preparedRoundRef.current !== round.id) {
      const alreadySet =
        store.role === "host" &&
        store.randomWord === room.current_word &&
        store.possibleWords.length > 0;
      if (!alreadySet) {
        if (!words || words.length === 0) return; // diccionario aún cargando
        store.setRandomWord(room.current_word);
        const list = computePossibleWords(room.current_word, words);
        store.setPossibleWords(list);
        // (seen on this phone too: its own games avoid them)
        rememberBoard(room.current_word, list);
        store.setHiddenLetterIndex(
          Math.floor(Math.random() * room.current_word.length),
        );
      }
      preparedRoundRef.current = round.id;
    }

    // Jugador que vuelve (recarga) estando la sala en lobby/fin: necesitamos
    // el diccionario para reconstruir las palabras de la última ronda.
    // (also the host after a reload: it comes back in "room" mode)
    const rejoiningSummary =
      store.mode === "room" &&
      (room.state === "lobby" || room.state === "lost");
    if (rejoiningSummary && (!words || words.length === 0)) return;

    const key = `${room.state}:${round?.id ?? 0}`;
    if (appliedKeyRef.current === key) return;
    appliedKeyRef.current = key;

    // Joined mid-round: waits in the room until that round ends (then the
    // summary between rounds, and the next round like everyone)
    const lateWaiting =
      store.role === "player" && !!loadRoomSession(room.code)?.lateJoin;
    if (lateWaiting && (room.state === "lobby" || room.state === "lost")) {
      clearLateJoin(room.code);
    }

    switch (room.state) {
      case "loading":
        if (lateWaiting) break;
        if (store.mode !== "loading") store.setMode("loading");
        break;
      case "game":
        if (lateWaiting) break;
        if (store.mode !== "game") store.setMode("game");
        break;
      case "lobby":
      case "lost": {
        // El host gestiona su propio fin de ronda (puntos, nivel...), salvo
        // al volver tras recargar (está en "room"): entonces se le lleva al
        // resumen como a los jugadores (su progreso viene de la sesión).
        if (store.role !== "player" && store.mode !== "room") break;
        const target = room.state;
        // A phone the host's run already took there (see realtime/roundEnd):
        // only the words, complete now
        const early = store.role === "player" && store.mode === target;
        const fromRound =
          ["game", "loading", "room"].includes(store.mode) ||
          (store.mode === "lobby" && target === "lost");
        if (!early && !fromRound) break;
        const roundId = round?.id ?? null;
        const roundWord = round?.current_word ?? null;
        void (async () => {
          // Aseguramos tener todas las palabras acertadas antes de mostrarlas
          await Promise.race([
            roomRealtime.resync(),
            new Promise((r) => setTimeout(r, FINALIZE_SYNC_TIMEOUT_MS)),
          ]);
          const rt = useRoomRealtimeStore.getState();
          if (rt.room?.state !== target || (rt.round?.id ?? null) !== roundId) {
            return; // el estado ya ha cambiado; lo aplicará el siguiente ciclo
          }
          const s = useGameStore.getState();
          const correct = roundId ? (rt.wordsByRound[roundId] ?? []) : [];
          // Tras recargar no tenemos las palabras de la ronda: se recalculan
          const possible =
            roundWord && (s.randomWord !== roundWord || s.possibleWords.length === 0)
              ? computePossibleWords(roundWord, words ?? [])
              : s.possibleWords;
          s.setLastLevelWords(buildLastLevelWords(possible, correct));
          if (early) return;
          s.setLastRoundPoints(0);
          s.setMode(target);
        })();
        break;
      }
      default:
        break;
    }
  }, [room, round, words, roomCode, players]);
}
