import { useState, useCallback, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

import GameSound from "../atoms/GameSound";
import FullscreenButton from "../atoms/FullscreenButton";
import RoomCodeButton from "../atoms/RoomCodeButton";
import DifficultyTag from "../atoms/DifficultyTag";
import MechanicsModal from "../atoms/MechanicsModal";
import WordListDisplay from "../atoms/WordListDisplay";
import WordFeedbackModal from "../atoms/WordFeedbackModal";
import HelpButton from "../atoms/HelpButton";
import BackHomeButton from "../atoms/BackHomeButton";
import ModeHowtoButton from "../atoms/ModeHowtoButton";
import LevelJump from "../atoms/LevelJump";
import LobbyStatsContainer from "../atoms/LobbyStatsContainer";
import NextChallengesSection from "../atoms/NextChallengesSection";
import ReconnectButton from "../atoms/ReconnectButton";
import ArcadeBetween from "./arcade/ArcadeBetween";
import useArcadeStore from "../store/useArcadeStore";

import useRemoveSeconds from "../hooks/useRemoveSeconds";
import useRandomWords from "../hooks/useRandomWords";
import useSetMechanics from "../hooks/useSetMechanics";
import useRealtimeConnection from "../hooks/useRealtimeConnection";

import useGameStore from "../store/useGameStore";

import levelPassedSound from "../assets/sounds/win.mp3";

import { LEVELS_TO_ADVANCE } from "../constant";
import SegmentedTabs from "../atoms/SegmentedTabs";
import RoomRankingPanel from "../atoms/RoomRankingPanel";
import useBroadcastSummary from "../hooks/useBroadcastSummary";
import useLastWordsWithNames from "../hooks/useLastWordsWithNames";
import useRequestSummary from "../hooks/useRequestSummary";
import { roomRealtime, useRoomRealtimeStore } from "../realtime/roomRealtime";
import { startRound } from "../services/multiplayer";
import { showToast } from "../atoms/Toast";
import { primeMobileKeyboard } from "../utils/mobileKeyboard";
import useMobileLayout from "../hooks/useMobileLayout";
import { playSound } from "../utils/sound";
import { noteWin, perfectJustPlayed } from "../utils/sfx";
import { useActiveMode } from "../modes";
import { arcadeRoundTime } from "../modes/arcade";
import { getResumedLobby } from "../utils/savedGame";

export default function GameLobby() {
  const {
    playerName,
    setMode,
    totalPoints,
    level,
    lastRoundPoints,
    levelsToAdvance,
    lastLevelWords,
    gameTime,
    gameMechanics,
    gameDifficulty,
    players,
    role,
    roomCode,
    randomWord,
    numberOfRounds,
    numberOfPerfectRounds,
    volume,
  } = useGameStore();

  const isMulti = players === "multi";
  const isPlayer = isMulti && role === "player";
  const isMobile = useMobileLayout();
  // Multiplayer (any role, any screen): summary of the level / room ranking
  const [tab, setTab] = useState<"summary" | "ranking">("summary");
  const showSummary = !isMulti || tab === "summary";

  const { t } = useTranslation();

  const [canAdvance, setCanAdvance] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedMechanic, setSelectedMechanic] = useState("");
  const [isFeedbackModalOpen, setIsFeedbackModalOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isAdvancing, setIsAdvancing] = useState(false);
  // Back from a saved game: the round was settled before (no fanfare, the
  // next level's challenges already drawn)
  const [resumed] = useState(() => !!getResumedLobby());

  useEffect(() => {
    if (!audioRef.current && !resumed) {
      audioRef.current = new Audio(levelPassedSound);
      audioRef.current.volume = volume;
      // A whole board already played it, with the last word
      if (!perfectJustPlayed()) {
        playSound(audioRef.current);
        noteWin();
      }
    }

    const timer = setTimeout(() => {
      setCanAdvance(true);
      containerRef.current?.focus();
    }, 2000);

    return () => {
      clearTimeout(timer);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
    };
  }, [volume, resumed]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
    }
  }, [volume]);

  const handleMechanicClick = (mechanicKey: string) => {
    setSelectedMechanic(mechanicKey);
    setIsModalOpen(true);
  };

  // Solo generar mecánicas y palabras aleatorias si NO es daily challenge
  // Para daily challenge, estos valores ya están establecidos
  const activeMode = useActiveMode();
  const isArcade = activeMode.id === "arcade";
  // (INFINITO's room players: the host's challenges come with its run)
  useSetMechanics(
    gameMechanics,
    level,
    activeMode.generatesMechanics && !(isArcade && isPlayer) && !resumed,
  );
  useRandomWords(gameDifficulty);
  const secondsToRemove = useRemoveSeconds();

  // Only the host computes the level summary: it shares it with the room and
  // players show what it sends (until then, just the words)
  const roundId = useRoomRealtimeStore((s) => s.round?.id ?? null);
  const rtSummary = useRoomRealtimeStore((s) => s.summary);
  useBroadcastSummary(
    isMulti && role === "host" && roundId
      ? {
          round_id: roundId,
          kind: "lobby",
          level,
          levels_to_advance: levelsToAdvance,
          last_round_points: lastRoundPoints,
          total_points: totalPoints,
          game_time: gameTime,
          seconds_to_remove: secondsToRemove,
          number_of_rounds: numberOfRounds,
          perfect_rounds: numberOfPerfectRounds,
          mechanics: gameMechanics,
        }
      : null,
  );
  const playerSummary =
    isPlayer && rtSummary?.kind === "lobby" && rtSummary.round_id === roundId
      ? rtSummary
      : null;
  const view = isPlayer
    ? playerSummary && {
        level: playerSummary.level,
        levelsToAdvance: playerSummary.levels_to_advance,
        lastRoundPoints: playerSummary.last_round_points,
        totalPoints: playerSummary.total_points,
        gameTime: playerSummary.game_time,
        secondsToRemove: playerSummary.seconds_to_remove,
        numberOfRounds: playerSummary.number_of_rounds,
        numberOfPerfectRounds: playerSummary.perfect_rounds,
        mechanics: playerSummary.mechanics,
      }
    : {
        level,
        levelsToAdvance,
        lastRoundPoints,
        totalPoints,
        gameTime,
        secondsToRemove,
        numberOfRounds,
        numberOfPerfectRounds,
        mechanics: gameMechanics,
      };
  const words = useLastWordsWithNames(lastLevelWords, isMulti);
  useRequestSummary(isPlayer && !playerSummary && !isArcade);
  // INFINITO: a new round settled, its screens from the start
  const arcadeLastId = useArcadeStore((s) => s.lastId);

  const {
    status: connectionStatus,
    syncNow,
    isSyncing,
  } = useRealtimeConnection();

  const showReconnectButton = isPlayer;

  const handleAdvance = useCallback(async () => {
    // Players wait for the host (Enter on the panel must not advance them)
    if (isPlayer || !canAdvance || isAdvancing) return;
    // Same tap opens the keyboard on iOS for the next round (see
    // primeMobileKeyboard); also for the host that plays
    primeMobileKeyboard();

    if (players === "multi" && role === "host" && roomCode && randomWord) {
      setIsAdvancing(true);
      try {
        // gameTime ya incluye los segundos ganados/perdidos de esta ronda
        // (arcade: plus what the next level's era adds, RELOJ GENEROSO)
        const { gameTime, level: nextLevel } = useGameStore.getState();
        const duration = isArcade ? arcadeRoundTime(nextLevel, gameTime) : gameTime;
        const { error } = await startRound(roomCode, randomWord, duration);

        if (error) {
          showToast(t("room.errors.advance"), "error");
          console.error("Error advancing to next round:", error);
          return;
        }

        // The new round in the store before the game screen mounts: its clock
        // starts from it, not from the previous round's start (at 0 for a
        // moment, with the input disabled)
        await roomRealtime.resync();
        setMode("loading");
      } catch (err) {
        console.error("Unexpected error advancing round:", err);
        showToast(t("room.errors.advance"), "error");
      } finally {
        setIsAdvancing(false);
      }
    } else {
      setMode("loading");
    }
  }, [
    t,
    canAdvance,
    isAdvancing,
    isPlayer,
    isArcade,
    players,
    role,
    roomCode,
    randomWord,
    setMode,
  ]);

  const actions = (
    <div className="h-section gap-xs f-jc-c mb-sm screen-actions">
      {isPlayer ? (
        <div className="score__container--box dark">
          <p className="txt-center">{t("game.waitingForHost")}</p>
        </div>
      ) : (
        <button
          onClick={handleAdvance}
          data-key-next
          disabled={!canAdvance || isAdvancing}
          className={!canAdvance || isAdvancing ? "btn button-disabled" : "btn"}
        >
          {t("lobby.playLevel", { level })}
        </button>
      )}
      {showReconnectButton && (
        <ReconnectButton
          onClick={syncNow}
          disabled={isSyncing}
          connectionStatus={connectionStatus}
        />
      )}
    </div>
  );

  // INFINITO arcade: its own screens between rounds, like BABEL's (rooms:
  // the host's run on every device; the phones wait for the host to go on)
  if (isArcade) {
    return (
      <ArcadeBetween
        key={arcadeLastId}
        onAdvance={handleAdvance}
        canAdvance={canAdvance && !isAdvancing}
        waiting={isPlayer}
      />
    );
  }

  return (
    <>
      <div
        ref={containerRef}
        className="game__container game__container--lobby f-jc-c"
        tabIndex={0}
        role="button"
        aria-label={t("lobby.advanceAria")}
      >
        <div className="difficulty-tag">
          <DifficultyTag
            gameDifficulty={gameDifficulty}
          />
        </div>
        {view?.levelsToAdvance === LEVELS_TO_ADVANCE.FIVE_STAR ? (
          <h1 className="screen-ribbon screen-ribbon--green">{t("lobby.perfect")}</h1>
        ) : (
          <h1 className="screen-ribbon screen-ribbon--green">{t("lobby.congratulations")}</h1>
        )}
        {isMulti && (
          <SegmentedTabs
            tabs={[
              { key: "summary", label: t("common.summary") },
              { key: "ranking", label: t("common.ranking") },
            ]}
            active={tab}
            onChange={setTab}
          />
        )}
        {isMulti && tab === "ranking" && (
          <div className="score__container--box dark w100 mobile-ranking multi-tab-panel">
            <RoomRankingPanel />
          </div>
        )}
        {showSummary && view && !isMobile && (
          <LevelJump
            from={view.level - view.levelsToAdvance}
            to={view.level}
          />
        )}
        {showSummary && !view && (
          <p className="txt-center unguessed">{t("lobby.loadingSummary")}</p>
        )}
        {showSummary && (
          <div className="game__summary">
            {view && (
              <LobbyStatsContainer
                level={view.level}
                levelsToAdvance={view.levelsToAdvance}
                lastRoundPoints={view.lastRoundPoints}
                totalPoints={view.totalPoints}
                gameTime={view.gameTime}
                numberOfRounds={view.numberOfRounds}
                numberOfPerfectRounds={view.numberOfPerfectRounds}
                secondsToRemove={view.secondsToRemove}
                showLevel={isMobile}
              />
            )}
            <WordListDisplay
              lastLevelWords={words}
              columns={3}
              playerName={isMulti ? playerName : undefined}
            />
            {view?.mechanics && (
              <>
                <NextChallengesSection
                  gameMechanics={view.mechanics}
                  canAdvance={canAdvance}
                  onMechanicClick={handleMechanicClick}
                />
                <MechanicsModal
                  isOpen={isModalOpen}
                  setModalOpen={setIsModalOpen}
                  mechanicType={selectedMechanic}
                />
              </>
            )}
          </div>
        )}
        {showSummary && view && view.secondsToRemove > 0 && (
          <h3
            dangerouslySetInnerHTML={{
              __html: t("lobby.lessTime", { seconds: view.secondsToRemove }),
            }}
          ></h3>
        )}
        {showSummary &&
          view?.levelsToAdvance === LEVELS_TO_ADVANCE.FIVE_STAR && (
            <h3
              dangerouslySetInnerHTML={{ __html: t("lobby.perfectBonus") }}
            ></h3>
          )}
        {showSummary &&
          !isArcade &&
          view?.levelsToAdvance === LEVELS_TO_ADVANCE.THREE_STAR && (
            <h3
              dangerouslySetInnerHTML={{ __html: t("lobby.threeStarBonus") }}
            ></h3>
          )}
        {!isMobile && actions}
        {/* Top-right corner: "¿Falta algo?" next to the sound button */}
        {/* Mobile: top-left of the logo row, facing "¿Falta algo?" */}
        {/* Back, always on the left (as on the home screen) */}
        <BackHomeButton className="back-control--corner" />
        {/* Next to it, the mode: how it is played */}
        <ModeHowtoButton />
        <div className="panel-actions">
          <HelpButton onClick={() => setIsFeedbackModalOpen(true)} />
          <RoomCodeButton />
          <FullscreenButton />
          <GameSound />
        </div>
        <WordFeedbackModal
          isOpen={isFeedbackModalOpen}
          setModalOpen={setIsFeedbackModalOpen}
          lastLevelWords={lastLevelWords}
          difficulty={gameDifficulty}
          roomName={playerName}
        />
      </div>
      {/* Mobile: outside the panel, stuck to the bottom of the screen */}
      {isMobile && actions}
    </>
  );
}
