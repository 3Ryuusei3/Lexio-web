import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import BackHomeButton from "../atoms/BackHomeButton";
import FullscreenButton from "../atoms/FullscreenButton";
import useGameStore from "../store/useGameStore";
import useGameFields from "../store/useGameFields";
import useAuthStore from "../store/useAuthStore";
import { UserMark } from "../atoms/UserIcon";
import useRandomWords from "../hooks/useRandomWords";
import { startRound } from "../services/multiplayer";
import useJoinRoom from "../hooks/useJoinRoom";
import useHostPlays from "../hooks/useHostPlays";
import { roomRealtime, useRoomRealtimeStore } from "../realtime/roomRealtime";
import { sfx } from "../utils/sfx";
import { isValidPlayerName, sanitizePlayerName } from "../utils";
import { useTranslation } from "react-i18next";
import RoomLanguageBar from "../atoms/RoomLanguageBar";
import { showToast } from "../atoms/Toast";
import useMobileLayout from "../hooks/useMobileLayout";
import { primeMobileKeyboard } from "../utils/mobileKeyboard";
import SegmentedTabs from "../atoms/SegmentedTabs";
import RoomInvitePanel from "../atoms/RoomInvitePanel";
import useGroupName from "../hooks/useGroupName";
import useBabelStore from "../store/useBabelStore";
import { prepareBabelRoomRun, resetBabelRun } from "../modes/babel/controller";
import useRoomCaptain from "../hooks/useRoomCaptain";
import RoomPlayersList, { useListedPlayers } from "../atoms/RoomPlayersList";
import useSprintStore from "../store/useSprintStore";
import SprintKindPicker from "../atoms/SprintKindPicker";
import { prepareSprint } from "../modes/sprint/controller";
import { useSprintPlayers } from "../modes/sprint/useSprint";
import { arcadeRoundTime } from "../modes/arcade";
import useArcadeStore, { resetArcadeRun } from "../store/useArcadeStore";
import { ArcadeIntro } from "./arcade/ArcadeBetween";
import BabelWelcome from "./babel/BabelWelcome";
import { FiestaRoomSettings } from "./fiesta/FiestaRoomOptions";
import { ModeOnboarding } from "../lazyScreens";
import { highlightHowto, isHowtoMode, type HowtoMode } from "../utils/howtoSeen";
import HowtoPicker from "../atoms/HowtoPicker";

export default function GameRoom() {
  const { t } = useTranslation();
  const {
    roomCode,
    playerName,
    setPlayerName,
    role,
    roomId,
    setMode,
    randomWord,
    gameDifficulty,
    gameMode,
    setNameModalOpen,
  } = useGameFields(
    "roomCode",
    "playerName",
    "setPlayerName",
    "role",
    "roomId",
    "setMode",
    "randomWord",
    "gameDifficulty",
    "gameMode",
    "setNameModalOpen",
  );
  const isAccount = useAuthStore((s) => s.status === "account");
  const myUserId = useAuthStore((s) => s.profile?.id);
  const isBabel = gameMode === "babel";
  const isFiesta = gameMode === "fiesta";
  const isSprint = gameMode === "sprint";
  // (phones: how the host has set it)
  const sprintKind = useSprintStore((s) => s.kind);
  const sprintPlayers = useSprintPlayers();

  // Genera la palabra de la primera ronda (solo host; respeta la dificultad)
  useRandomWords(gameDifficulty);

  // Jugadores y presencia vienen de la capa de tiempo real (useRoomSync)
  const roomPlayers = useRoomRealtimeStore((s) => s.players);
  const [nameError, setNameError] = useState(false);
  const { join, joinError, setJoinError } = useJoinRoom();
  const [isStarting, setIsStarting] = useState(false);

  const isHost = role === "host";
  const isMobile = useMobileLayout();
  const arcadeWelcome = useArcadeStore((s) => s.welcome) && gameMode === "arcade";
  const babelWelcome = useBabelStore((s) => s.welcome && s.multi) && isBabel;

  // BABEL host: a clean run for this room while it waits (the captain
  // picked stays). Not after a reload mid-game: the room isn't waiting.
  const rtRoomState = useRoomRealtimeStore((s) => s.room?.state);
  useEffect(() => {
    if (!isHost || !isBabel || rtRoomState !== "room") return;
    const { captainId, captainAway } = useBabelStore.getState();
    resetBabelRun();
    useBabelStore.getState().patch({ multi: true, captainId, captainAway });
  }, [isHost, isBabel, rtRoomState]);

  const nonHostPlayers = useMemo(
    () => roomPlayers.filter((p) => p.role !== "host"),
    [roomPlayers],
  );
  // Without a main screen the host is one more player in the list
  const hostPlays = useHostPlays();
  const groupName = useGroupName();
  const listedPlayers = useListedPlayers();

  const canStart = nonHostPlayers.length >= 1;

  // Somebody joins: a pop on the host's screen (the phones are silent)
  const joinedRef = useRef<number | null>(null);
  useEffect(() => {
    const n = nonHostPlayers.length;
    if (joinedRef.current !== null && n > joinedRef.current) sfx("join");
    joinedRef.current = n;
  }, [nonHostPlayers.length]);

  const handleStart = async () => {
    if (!roomCode || !canStart || isStarting || !randomWord) return;
    // INFINITO / BABEL: a fresh run and its welcome first, on every device
    // (sent with the run); the host starts the round from it
    if (gameMode === "arcade" && !useArcadeStore.getState().welcome) {
      resetArcadeRun();
      useArcadeStore.setState({ welcome: true });
      return;
    }
    if (isBabel && !useBabelStore.getState().welcome) {
      prepareBabelRoomRun();
      useBabelStore.getState().patch({ welcome: true });
      return;
    }
    // Host that plays: the same tap opens its keyboard (see primeMobileKeyboard)
    primeMobileKeyboard();
    setIsStarting(true);
    try {
      // (BABEL: the shared run was set on floor 1 with its welcome)
      // FIESTA: a fresh party (it starts after the countdown)
      if (isFiesta) {
        const { resetFiesta } = await import("../modes/fiesta/controller");
        resetFiesta();
      }
      // SPRINT: its first boards, picked while the room waited
      if (isSprint && useSprintStore.getState().boards.length === 0) {
        await prepareSprint(useSprintStore.getState().roomKind, sprintPlayers);
      }
      // (INFINITO: the fresh run was set with its welcome)
      // INFINITO arcade: level 1's era can add seconds (RELOJ GENEROSO)
      const { gameTime, level } = useGameStore.getState();
      const duration = gameMode === "arcade" ? arcadeRoundTime(level, gameTime) : gameTime;
      const { data, error } = await startRound(roomCode, randomWord, duration);

      if (error || !data) {
        console.error("Error starting the game:", error);
        showToast(t("room.errors.start"), "error");
        return;
      }

      // The welcome goes away for everyone with the round
      if (gameMode === "arcade") useArcadeStore.setState({ welcome: false });
      if (isBabel) useBabelStore.getState().patch({ welcome: false });
      // The new round in the store before the game screen mounts: its clock
      // starts from it, not from the previous round's start (at 0 for a
      // moment, with the input disabled)
      await roomRealtime.resync();
      setMode("loading");
    } catch {
      showToast(t("room.errors.start"), "error");
    } finally {
      setIsStarting(false);
    }
  };

  const handleJoin = async () => {
    setJoinError(null);
    if (!roomCode || !playerName) return;
    if (!isValidPlayerName(playerName)) {
      setNameError(true);
      return;
    }

    await join(roomCode, playerName);
  };

  const showJoinForm = !isHost && (role !== "player" || !roomId);

  // Host with a main screen on a desktop: QR and players side by side (it is
  // what the TV shows). Everyone else (host that plays, players, phones):
  // tabs, so each part gets the whole panel.
  const mainScreen = isHost && !hostPlays;
  const useTabs = !(mainScreen && !isMobile);
  const [roomTab, setRoomTab] = useState<"invite" | "players">(
    isHost ? "invite" : "players",
  );

  // "CÓMO JUGAR": pick the game in general (LEXIO) or the room's mode.
  // Nothing opens by itself here; the button stands out until both are seen
  const [howtoPicker, setHowtoPicker] = useState(false);
  const [howto, setHowto] = useState<HowtoMode | null>(null);
  const roomHowto = isHowtoMode(gameMode) ? gameMode : null;
  const howtoNew = !!roomHowto && (highlightHowto("lexio") || highlightHowto(roomHowto));
  const howtoButton = roomHowto && (
    <button
      type="button"
      className={`btn home-howto ${howtoNew ? "howto-btn--new" : ""}`}
      onClick={() => setHowtoPicker(true)}
    >
      {t("onboarding.common.room.button")}
    </button>
  );
  // Players in the room (host and players see the same list)
  const { canChange } = useRoomCaptain();
  const playersPanel = (
    <div className="v-section score__container--box dark player-list room-players">
      {!useTabs && <h2 className="highlight">{t("room.playersList")}</h2>}
      <RoomPlayersList kick />
      {/* Why it can't start yet, where the players will show up */}
      {isHost && !canStart && <p className="room-players__need">{t("room.needPlayer")}</p>}
      {isFiesta && listedPlayers.length > 0 && (
        <p className="captain-note">★ {t(mainScreen ? "fiesta.room.hostNote" : canChange ? "fiesta.room.changeNote" : "fiesta.room.hostNotePhone")}</p>
      )}
      {isBabel && (
        <p className="captain-note">
          ★{" "}
          {hostPlays
            ? t("babel.room.captainNoteShared")
            : t(isHost ? "babel.room.captainNote" : "babel.room.changeNote")}
        </p>
      )}
    </div>
  );

  // Everyone on their device: the group's name, so all know their game
  // (FIESTA's is optional: with none, the room has the host's name)
  const unnamed = isFiesta && groupName === roomPlayers.find((p) => p.role === "host")?.name;
  const groupHeading = groupName && !unnamed && (
    <h2 className="txt-center">
      <span className="unguessed">{t("room.group")} </span>
      <span className="won">{groupName}</span>
    </h2>
  );

  const roomTabs = (
    <>
      {groupHeading}
      <SegmentedTabs
        tabs={[
          { key: "invite", label: t("room.invite") },
          {
            key: "players",
            label: `${t("room.players")} (${listedPlayers.length})`,
          },
        ]}
        active={roomTab}
        onChange={setRoomTab}
      />
      {roomTab === "invite" ? <RoomInvitePanel /> : playersPanel}
    </>
  );

  const startBlock = (
    <div className={isMobile ? "screen-actions" : "room-lobby__action"}>
      <button
        className="btn btn--start"
        disabled={!canStart || isStarting}
        onClick={() => void handleStart()}
      >
        {t("room.startGame")}
      </button>
    </div>
  );
  // Players: the same place says that the host starts it
  const waitingBlock = (
    <div className={isMobile ? "screen-actions" : "room-lobby__action"}>
      <button type="button" className="btn room-waiting" disabled>
        {rtRoomState && rtRoomState !== "room" ? t("room.lateWaiting") : t("game.waitingForHost")}
      </button>
    </div>
  );

  const joinAction = (
    <div className={isMobile ? "screen-actions" : "room-lobby__action"}>
      <button
        className="btn btn--start"
        onClick={handleJoin}
        disabled={!isValidPlayerName(playerName)}
      >
        {t("room.joinIn")}
      </button>
    </div>
  );

  // INFINITO / BABEL: the run's welcome, the host's (phones wait)
  if (arcadeWelcome && !showJoinForm)
    return <ArcadeIntro onStart={() => void handleStart()} waiting={!isHost} />;
  if (babelWelcome && !showJoinForm)
    return <BabelWelcome onStart={() => void handleStart()} waiting={!isHost} />;

  return (
    <>
      <div className="game__container game__container--join">
        <BackHomeButton className="back-control--corner" />
        {/* Computers (e.g. the main screen everyone looks at): full screen */}
        <div className="panel-actions">
          {!isHost && !showJoinForm && howtoButton}
          <FullscreenButton />
        </div>
        {/* Ribbon on the panel's top edge: what this screen is */}
        <h1
          className={`screen-ribbon room-mode-ribbon room-mode--${gameMode}`}
        >
          {showJoinForm && !isHost
            ? t("room.joinTitle")
            : t("room.modeTitle", { mode: t(`modes.${gameMode}`, { defaultValue: gameMode.toUpperCase() }) })}
        </h1>
        {isHost ? (
          <div className="room-lobby">
            {useTabs ? (
              roomTabs
            ) : (
              <div className="room-lobby__split">
                <RoomInvitePanel />
                {playersPanel}
              </div>
            )}
            {isFiesta && <FiestaRoomSettings />}
            {isSprint && <SprintKindPicker />}
            {!isMobile && startBlock}
          </div>
        ) : showJoinForm ? (
          <div className="game__room room-join">
            <div className="room-join__part">
              <small className="room-join__label">{t("room.joinCode")}</small>
              <p className="room-join__code">{roomCode}</p>
            </div>
            <div className="room-join__part room-join__who">
              <small className="room-join__label">{t(isAccount ? "room.joinAs" : "room.joinName")}</small>
              {isAccount ? (
                // Account: joins with its own name (change it in the profile)
                <p className="room-join__name">
                  <UserMark userId={myUserId} name={playerName} />
                  {playerName}
                </p>
              ) : (
                <>
                  <input
                    className="mx-auto"
                    type="text"
                    placeholder={t("common.typePlayerName")}
                    value={playerName}
                    maxLength={12}
                    onChange={(e) => {
                      setNameError(false);
                      setJoinError(null);
                      setPlayerName(sanitizePlayerName(e.target.value));
                    }}
                  />
                  <button
                    type="button"
                    className="access-modal__link mx-auto"
                    onClick={() => setNameModalOpen(true)}
                  >
                    {t("auth.haveAccount")}
                  </button>
                </>
              )}
              {(nameError || joinError) && (
                <small className="txt-center lost">{nameError ? t("gameStart.nameError") : joinError}</small>
              )}
            </div>
          </div>
        ) : (
          <div className="room-lobby">
            {isSprint && sprintKind !== "solo" && (
              <p className="sprint-kind__note">
                <b>{t(`sprint.kinds.${sprintKind}`)}</b> {t(`sprint.kindDesc.${sprintKind}`)}
              </p>
            )}
            <RoomLanguageBar />
            {roomTabs}
            {!isMobile && waitingBlock}
          </div>
        )}
        {showJoinForm && !isMobile && joinAction}
      </div>
      {/* Mobile: outside the panel, stuck to the bottom of the screen */}
      {showJoinForm && isMobile && joinAction}
      {!showJoinForm && isMobile && (isHost ? startBlock : waitingBlock)}
      {howtoPicker && roomHowto && (
        <HowtoPicker
          mode={roomHowto}
          onClose={() => setHowtoPicker(false)}
          onPick={(m) => {
            setHowtoPicker(false);
            setHowto(m);
          }}
        />
      )}
      {howto && (
        <Suspense fallback={null}>
          <ModeOnboarding mode={howto} isOpen onClose={() => setHowto(null)} />
        </Suspense>
      )}
    </>
  );
}
