import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

import TopScores from "../atoms/TopScores";
import ArcadeLost from "./arcade/ArcadeLost";
import SegmentedTabs from "../atoms/SegmentedTabs";
import RoomRankingPanel from "../atoms/RoomRankingPanel";
import useBroadcastSummary from "../hooks/useBroadcastSummary";
import useLastWordsWithNames from "../hooks/useLastWordsWithNames";
import useRequestSummary from "../hooks/useRequestSummary";
import useGroupName from "../hooks/useGroupName";
import ClanJoinPrompt from "../atoms/ClanJoinPrompt";
import { useRoomRealtimeStore } from "../realtime/roomRealtime";
import GameSound from "../atoms/GameSound";
import FullscreenButton from "../atoms/FullscreenButton";
import DifficultyTag from "../atoms/DifficultyTag";
import type Difficulty from "../types/Difficulty";
import WordListDisplay from "../atoms/WordListDisplay";
import StatBox from "../atoms/StatBox";
import WordFeedbackModal from "../atoms/WordFeedbackModal";
import HelpButton from "../atoms/HelpButton";
import BackHomeButton from "../atoms/BackHomeButton";

import useGameStore from "../store/useGameStore";
import useGameFields from "../store/useGameFields";
import { resetArcadeRun } from "../store/useArcadeStore";
import useMobileLayout from "../hooks/useMobileLayout";
import useLanguageWords from "../hooks/useLanguageWords";
import useRoomManager from "../hooks/useRoomManager";

import gameOverSound from "../assets/sounds/gameover.mp3";
import { getMode, useActiveMode } from "../modes";
import { showToast } from "../atoms/Toast";
import { saveRoomSession } from "../realtime/roomSession";
import { countLetters, canFormWord } from "../utils";
import { playSound } from "../utils/sound";
import { soloPlayName } from "../utils/soloName";

export default function GameLost() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const {
    setMode,
    totalPoints,
    setTotalPoints,
    level,
    setLevel,
    playerName,
    highestScore,
    setHighestScore,
    lastLevelWords,
    setGameMechanics,
    setGameTime,
    setLevelsToAdvance,
    players,
    role,
    numberOfRounds,
    setNumberOfRounds,
    numberOfPerfectRounds,
    setNumberOfPerfectRounds,
    gameDifficulty,
    volume,
    roomCode,
    setRoomCode,
    setRoomId,
    setPlayerId,
    setRandomWord,
    setPossibleWords,
    setHiddenLetterIndex,
    setPreviousRoundsWords,
    currentChallengeNumber,
    dailySaved,
    dailySeconds,
  } = useGameFields(
    "setMode",
    "totalPoints",
    "setTotalPoints",
    "level",
    "setLevel",
    "playerName",
    "highestScore",
    "setHighestScore",
    "lastLevelWords",
    "setGameMechanics",
    "setGameTime",
    "setLevelsToAdvance",
    "players",
    "role",
    "numberOfRounds",
    "setNumberOfRounds",
    "numberOfPerfectRounds",
    "setNumberOfPerfectRounds",
    "gameDifficulty",
    "volume",
    "roomCode",
    "setRoomCode",
    "setRoomId",
    "setPlayerId",
    "setRandomWord",
    "setPossibleWords",
    "setHiddenLetterIndex",
    "setPreviousRoundsWords",
    "currentChallengeNumber",
    "dailySaved",
    "dailySeconds",
  );

  const activeModeId = useActiveMode().id;
  const isDailyChallenge = activeModeId === "daily";
  // INFINITO arcade: its own ranking (by points)
  const rankingMode = activeModeId === "arcade" ? "arcade" : "infinite";
  const isDailyChallengeCompleted =
    isDailyChallenge &&
    lastLevelWords.length > 0 &&
    lastLevelWords.every((word) => word.guessed);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const isMobileUa = useMobileLayout();
  const [isCreatingRoom, setIsCreatingRoom] = useState(false);
  const [isFeedbackModalOpen, setIsFeedbackModalOpen] = useState(false);
  // Single player on mobile: ranking is a tab of the screen instead of a
  // modal. Multiplayer (any device): summary / room ranking / global top.
  // The summary tab has the stats and the last level's words together.
  const [mobileTab, setMobileTab] = useState<"summary" | "ranking">(
    "summary",
  );
  const [multiTab, setMultiTab] = useState<"summary" | "ranking" | "top">(
    "summary",
  );
  const { words } = useLanguageWords(gameDifficulty);
  // Single player: did this game make it into the ranking?
  const [placement, setPlacement] = useState<{
    allTime: number | null;
    weekly: number | null;
    weeklyLast: { level: number; score: number } | null;
  } | null>(null);
  const roomManager = useRoomManager();
  const isMulti = players === "multi";
  const isPlayer = isMulti && role === "player";

  // The host shares the final numbers; players show what it sends
  const roundId = useRoomRealtimeStore((s) => s.round?.id ?? null);
  const rtSummary = useRoomRealtimeStore((s) => s.summary);
  useBroadcastSummary(
    isMulti && role === "host" && roundId
      ? {
          round_id: roundId,
          kind: "lost",
          level,
          levels_to_advance: 0,
          last_round_points: 0,
          total_points: totalPoints,
          game_time: 0,
          seconds_to_remove: 0,
          number_of_rounds: numberOfRounds,
          perfect_rounds: numberOfPerfectRounds,
          mechanics: null,
        }
      : null,
  );
  const playerSummary =
    isPlayer && rtSummary?.kind === "lost" && rtSummary.round_id === roundId
      ? rtSummary
      : null;
  const stats = isPlayer
    ? playerSummary && {
        level: playerSummary.level,
        totalPoints: playerSummary.total_points,
        numberOfRounds: playerSummary.number_of_rounds,
        numberOfPerfectRounds: playerSummary.perfect_rounds,
      }
    : { level, totalPoints, numberOfRounds, numberOfPerfectRounds };
  const namedLastWords = useLastWordsWithNames(lastLevelWords, isMulti);
  useRequestSummary(isPlayer && !playerSummary);
  const groupName = useGroupName();
  const rtRoomName = useRoomRealtimeStore((s) => s.room?.name ?? null);

  // Hook para resetear el estado del juego
  const resetGameState = () => {
    setTotalPoints(0);
    setLevel(1);
    setGameMechanics({
      fake: false,
      hidden: false,
      first: false,
      dark: false,
      still: false,
      mirrored: false,
    });
    setGameTime(getMode(useGameStore.getState().gameMode).startTime);
    setNumberOfPerfectRounds(0);
    setNumberOfRounds(0);
    setLevelsToAdvance(0);
    setPreviousRoundsWords([]);
    resetArcadeRun();
  };

  const handleExit = () => {
    if (players === "multi") {
      if (role === "host") {
        setMode("start");
        navigate("/game");
      } else {
        setMode("room");
        navigate(`/game?id=${roomCode}`);
      }
    } else {
      // (already on /game: navigating alone changed nothing)
      resetGameState();
      setMode("start");
      navigate("/game");
    }
  };

  const generateNewWord = () => {
    if (!words || words.length === 0) return null;

    const filteredWords = words.filter(
      (word: string) => word.length >= 4 && word.length <= 9,
    );
    const randomWord =
      filteredWords[Math.floor(Math.random() * filteredWords.length)];

    const lettersCount = countLetters(randomWord);
    const possible = filteredWords.filter((w: string) =>
      canFormWord(countLetters(w), lettersCount),
    );
    possible.sort(
      (a: string, b: string) => a.length - b.length || a.localeCompare(b),
    );

    return {
      word: randomWord,
      possibleWords: possible,
      hiddenIndex: Math.floor(Math.random() * randomWord.length),
    };
  };

  const handlePlayAgain = async () => {
    if (players === "multi" && role === "host") {
      setIsCreatingRoom(true);
      try {
        const newWordData = generateNewWord();
        if (!newWordData) {
          showToast(t("room.errors.word"), "error");
          setIsCreatingRoom(false);
          return;
        }

        setRandomWord(newWordData.word);
        setPossibleWords(newWordData.possibleWords);
        setHiddenLetterIndex(newWordData.hiddenIndex);

        // Usar RoomManager para crear nueva sala
        const newRoomCode = roomManager.generateRoomCode();
        const { hostPlays, groupName } = useGameStore.getState();
        const result = await roomManager.createNewRoomForRematch(
          roomCode,
          newRoomCode,
          playerName,
          gameDifficulty,
          hostPlays ? groupName : undefined,
        );

        if (result.error || !result.data) {
          showToast(t("room.errors.newRoom"), "error");
          setIsCreatingRoom(false);
          return;
        }

        setRoomCode(result.data.roomCode);
        setRoomId(result.data.roomId);
        setPlayerId(result.data.playerId);
        saveRoomSession({
          code: result.data.roomCode,
          roomId: result.data.roomId,
          playerId: result.data.playerId,
          name: playerName,
          role: "host",
        });

        resetGameState();

        navigate(`/game?id=${newRoomCode}`);
        setMode("room");
      } catch {
        showToast(t("room.errors.newRoom"), "error");
        setIsCreatingRoom(false);
      }
    } else if (players === "multi" && role === "player") {
      return;
    } else {
      setMode("start");
      resetGameState();
    }
  };

  useEffect(() => {
    if (!audioRef.current) {
      audioRef.current = new Audio(gameOverSound);
      audioRef.current.volume = volume;

      audioRef.current.addEventListener(
        "canplaythrough",
        () => {
          playSound(audioRef.current);
        },
        { once: true },
      );
    }

    if (totalPoints > highestScore.score) {
      setHighestScore({
        name: playerName,
        score: totalPoints,
      });
    }

    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
    };
  }, [totalPoints, highestScore.score, playerName, setHighestScore]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
    }
  }, [volume]);

  const ranking = isDailyChallenge ? (
    <TopScores
      end
      difficulty="daily"
      challengeNumber={currentChallengeNumber!}
      dailyDifficulty={gameDifficulty === "daily" ? undefined : gameDifficulty}
    />
  ) : (
    <TopScores
      end
      mode={rankingMode}
      difficulty={gameDifficulty}
      ownGame={
        isMulti ? undefined : { name: soloPlayName(), score: totalPoints, level }
      }
      onOwnPlacement={isMulti ? undefined : setPlacement}
    />
  );

  // Under the words: where this game landed in the ranking (single player)
  // (the daily: its place, or that only the first game ranks)
  const placementNote =
    isDailyChallenge ? (
      dailySaved && (
        <p className={`ranking-note ${dailySaved.first ? "ranking-note--in" : ""}`}>
          {dailySaved.first
            ? t("dailyChallenge.place", { place: dailySaved.place, players: dailySaved.players })
            : t("dailyChallenge.practice")}
        </p>
      )
    ) : !isMulti && placement ? (
      placement.allTime ? (
        <p className="ranking-note ranking-note--in">
          {t("topScores.inAllTime", { rank: placement.allTime })}
        </p>
      ) : placement.weekly ? (
        <p className="ranking-note ranking-note--in">
          {t("topScores.inWeekly", { rank: placement.weekly })}
        </p>
      ) : (
        <p className="ranking-note">
          {t("topScores.notIn")}
          {placement.weeklyLast && (
            <small>
              {t("topScores.notInHint", {
                level: placement.weeklyLast.level,
              })}
            </small>
          )}
        </p>
      )
    ) : null;

  const showSummary = isMulti
    ? multiTab === "summary"
    : !isMobileUa || mobileTab === "summary";

  const actions = isPlayer ? (
    <div className="h-section gap-xs f-jc-c mb-sm screen-actions">
      <div className="score__container--box dark">
        <p className="txt-center">{t("game.waitingForHost")}</p>
      </div>
      <button className="btn btn--sm btn--lose" onClick={handleExit}>
        {t("game.exit")}
      </button>
    </div>
  ) : (
    <div className="h-section gap-xs f-jc-c mb-sm screen-actions">
      {!isDailyChallenge && players === "multi" && (
        <button className="btn btn--sm btn--lose" onClick={handleExit}>
          {t("game.exit")}
        </button>
      )}
      <button
        className="btn"
        onClick={handlePlayAgain}
        disabled={!isDailyChallenge && isCreatingRoom}
      >
        {isDailyChallenge
          ? t("common.startNewGame")
          : isCreatingRoom
            ? t("game.creatingNewRoom")
            : t("common.playAgain")}
      </button>
    </div>
  );

  const reviewBlock = isDailyChallenge ? (
    <div className="stat-grid">
      <StatBox
        label={t("common.totalPoints")}
        value={totalPoints}
        accent="cyan"
        size="sm"
      />
      <StatBox
        label={t("dailyChallenge.info.words")}
        value={`${lastLevelWords.filter((w) => w.guessed).length}/${lastLevelWords.length}`}
        accent="yellow"
        size="sm"
      />
      <StatBox
        label={t("dailyChallenge.lastWord")}
        value={`${dailySeconds} ${t("common.seconds")}`}
        accent="red"
        size="sm"
      />
    </div>
  ) : stats ? (
    <div className={`stat-grid ${isMulti ? "stat-grid--2x2" : ""}`}>
      <StatBox
        label={t("common.reachedLevel")}
        value={stats.level}
        accent="yellow"
        size="sm"
      />
      <StatBox
        label={t("common.totalPoints")}
        value={stats.totalPoints}
        accent="cyan"
        size="sm"
      />
      <StatBox
        label={t("common.numberOfRounds")}
        value={stats.numberOfRounds}
        accent="orange"
        size="sm"
      />
      <StatBox
        label={t("common.perfectRounds")}
        value={stats.numberOfPerfectRounds}
        accent="green"
        size="sm"
      />
    </div>
  ) : (
    <p className="txt-center unguessed">{t("lobby.loadingSummary")}</p>
  );

  const wordsBlock = (
    <div className="v-section gap-sm lost-words">
      <WordListDisplay
        lastLevelWords={namedLastWords}
        columns={3}
        playerName={isMulti ? playerName : undefined}
      />
      {placementNote}
    </div>
  );

  // INFINITO arcade: its own end screen, like BABEL's (rooms too: the
  // host's run on every device)
  if (rankingMode === "arcade") {
    return (
      <ArcadeLost
        ranking={
          isMulti ? (
            <ArcadeRoomRanking
              difficulty={gameDifficulty}
              ownGame={{ name: rtRoomName || playerName, score: totalPoints, level }}
            />
          ) : (
            ranking
          )
        }
        placementNote={isMulti ? null : placementNote}
        words={namedLastWords}
        onPlayAgain={handlePlayAgain}
        onExit={handleExit}
        waiting={isPlayer}
        playAgainBusy={isMulti && isCreatingRoom}
        myName={isMulti ? playerName : undefined}
      />
    );
  }

  return (
    <>
      <div className="game__container game__container--lost f-jc-c">
        <div className="difficulty-tag">
          <DifficultyTag
            gameDifficulty={gameDifficulty}
          />
        </div>
        {isDailyChallenge ? (
          <h1
            className={`screen-ribbon ${isDailyChallengeCompleted ? "screen-ribbon--green" : ""}`}
          >
            {isDailyChallengeCompleted
              ? t("dailyChallenge.completed")
              : t("dailyChallenge.done")}
          </h1>
        ) : (
          <h1 className="screen-ribbon screen-ribbon--pink">{t("game.lost")}</h1>
        )}
        {isMulti ? (
          <SegmentedTabs
            tabs={[
              { key: "summary", label: t("common.summary") },
              { key: "ranking", label: t("common.ranking") },
              { key: "top", label: t("common.globalTop") },
            ]}
            active={multiTab}
            onChange={setMultiTab}
          />
        ) : (
          isMobileUa && (
            <SegmentedTabs
              tabs={[
                { key: "summary", label: t("common.summary") },
                { key: "ranking", label: t("common.ranking") },
              ]}
              active={mobileTab}
              onChange={setMobileTab}
            />
          )
        )}
        {showSummary && isMulti && (
          // Desktop: points and levels (2x2) on the left, words on the right.
          // Phones: one under the other.
          <div className="lost-summary">
            {reviewBlock}
            {wordsBlock}
          </div>
        )}
        {showSummary && !isMulti && reviewBlock}
        {/* Phones: the words right under the stats, same tab */}
        {showSummary && !isMulti && isMobileUa && wordsBlock}
        {showSummary && !isMulti && !isMobileUa && (
          <div className="game__summary">
            {wordsBlock}
            <div className="score__container--box pos-rel">{ranking}</div>
          </div>
        )}
        {/* Always mounted on phones (hidden outside its tab), so the note
            under the words knows where this game landed */}
        {!isMulti && isMobileUa && (
          <div
            className="score__container--box dark w100 mobile-ranking"
            hidden={mobileTab !== "ranking"}
          >
            {ranking}
          </div>
        )}
        {isMulti && multiTab === "ranking" && (
          <div className="score__container--box dark w100 mobile-ranking multi-tab-panel">
            <RoomRankingPanel />
          </div>
        )}
        {isMulti && multiTab === "top" && (
          <div className="score__container--box dark w100 mobile-ranking multi-tab-panel">
            {stats && (
              <h4 className="txt-center highlight">
                {groupName && (
                  <>
                    <span className="won">{groupName}</span>
                    {" · "}
                  </>
                )}
                {t("common.reachedLevel")}{" "}
                <span className="won">{stats.level}</span>
                {" · "}
                <span className="won">{stats.totalPoints}</span>{" "}
                {t("common.points")}
              </h4>
            )}
            <TopScores
              end
              difficulty={gameDifficulty}
              highlightCode={roomCode || undefined}
            />
          </div>
        )}
        {isMulti && <ClanJoinPrompt />}
        {!isMobileUa && actions}
        {/* Top-right corner: "¿Falta algo?" next to the sound button */}
        {/* Mobile: top-left of the logo row, facing "¿Falta algo?" */}
        {/* Back, always on the left (as on the home screen) */}
        <BackHomeButton className="back-control--corner" />
        <div className="panel-actions">
          <HelpButton onClick={() => setIsFeedbackModalOpen(true)} />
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
      {isMobileUa && actions}
    </>
  );
}

/** INFINITO in a room, the end: the room's players and the global top
 *  (where the group's game landed) */
function ArcadeRoomRanking({
  difficulty,
  ownGame,
}: {
  difficulty: Difficulty;
  ownGame: { name: string; score: number; level: number };
}) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<"room" | "top">("room");
  return (
    <>
      <SegmentedTabs
        tabs={[
          { key: "room", label: t("common.ranking") },
          { key: "top", label: t("common.globalTop") },
        ]}
        active={tab}
        onChange={setTab}
      />
      {tab === "room" ? (
        <RoomRankingPanel />
      ) : (
        <TopScores end mode="arcade" difficulty={difficulty} ownGame={ownGame} />
      )}
    </>
  );
}
