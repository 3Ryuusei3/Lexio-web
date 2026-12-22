import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import BackHomeButton from "../atoms/BackHomeButton";
import FullscreenButton from "../atoms/FullscreenButton";
import { QRCodeSVG } from "qrcode.react";
import useGameStore from "../store/useGameStore";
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
import InviteModal from "../atoms/InviteModal";
import useGroupName from "../hooks/useGroupName";
import useBabelStore from "../store/useBabelStore";
import { prepareBabelRoomRun, resetBabelRun } from "../modes/babel/controller";
import useFiestaStore from "../store/useFiestaStore";
import useSprintStore from "../store/useSprintStore";
import SprintKindPicker from "../atoms/SprintKindPicker";
import { prepareSprint } from "../modes/sprint/controller";
import { useSprintPlayers } from "../modes/sprint/useSprint";
import { arcadeRoundTime } from "../modes/arcade";
import useArcadeStore, { resetArcadeRun } from "../store/useArcadeStore";
import { ArcadeIntro } from "./arcade/ArcadeBetween";
import BabelWelcome from "./babel/BabelWelcome";
import { FiestaRoomSettings } from "./fiesta/FiestaRoomOptions";
import KickButton from "../atoms/KickButton";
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
    playerId,
    setMode,
    randomWord,
    gameDifficulty,
    gameMode,
    setNameModalOpen,
  } = useGameStore();
  const isAccount = useAuthStore((s) => s.status === "account");
  const myUserId = useAuthStore((s) => s.profile?.id);
  const isBabel = gameMode === "babel";
  const isFiesta = gameMode === "fiesta";
  const isSprint = gameMode === "sprint";
  // (phones: how the host has set it)
  const sprintKind = useSprintStore((s) => s.kind);
  const sprintPlayers = useSprintPlayers();
  const captainId = useBabelStore((s) => s.captainId);

  // Genera la palabra de la primera ronda (solo host; respeta la dificultad)
  useRandomWords(gameDifficulty);

  // Jugadores y presencia vienen de la capa de tiempo real (useRoomSync)
  const roomPlayers = useRoomRealtimeStore((s) => s.players);
  const online = useRoomRealtimeStore((s) => s.online);
  const presenceReady = useRoomRealtimeStore((s) => s.presenceReady);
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
    const keep = useBabelStore.getState().captainId;
    resetBabelRun();
    useBabelStore.getState().patch({ multi: true, captainId: keep });
  }, [isHost, isBabel, rtRoomState]);

  const nonHostPlayers = useMemo(
    () => roomPlayers.filter((p) => p.role !== "host"),
    [roomPlayers],
  );
  // Without a main screen the host is one more player in the list
  const hostPlays = useHostPlays();
  const groupName = useGroupName();
  const listedPlayers = useMemo(
    () => (hostPlays ? roomPlayers : nonHostPlayers),
    [hostPlays, roomPlayers, nonHostPlayers],
  );

  const canStart = nonHostPlayers.length >= 1;

  // Somebody joins: a pop on the host's screen (the phones are silent)
  const joinedRef = useRef<number | null>(null);
  useEffect(() => {
    const n = nonHostPlayers.length;
    if (joinedRef.current !== null && n > joinedRef.current) sfx("join");
    joinedRef.current = n;
  }, [nonHostPlayers.length]);

  /** trial (FIESTA): a short practice party, always the same */
  const handleStart = async (trial = false) => {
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
        resetFiesta(trial);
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

  const copyUrl = async () => {
    // navigator.clipboard only exists on https / localhost
    try {
      await navigator.clipboard.writeText(window.location.href);
      showToast(t("room.linkCopied"), "info", 2000);
    } catch {
      /* nothing to do: the code is on screen */
    }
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

  const [inviting, setInviting] = useState(false);
  // "CÓMO JUGAR": pick the game in general (LEXIO) or the room's mode.
  // Nothing opens by itself here; the button stands out until both are seen
  const [howtoPicker, setHowtoPicker] = useState(false);
  const [howto, setHowto] = useState<HowtoMode | null>(null);
  const roomHowto = isHowtoMode(gameMode) ? gameMode : null;
  const howtoNew = !!roomHowto && (highlightHowto("lexio") || highlightHowto(roomHowto));
  const howtoButton = roomHowto && (
    <button
      type="button"
      className={`btn btn--sm btn--ghost room-howto-btn ${howtoNew ? "howto-btn--new" : ""}`}
      onClick={() => setHowtoPicker(true)}
    >
      {t("onboarding.common.room.button")}
    </button>
  );
  const canInvite = isAccount && !!roomId && !!roomCode && (isHost || role === "player");

  // QR + room code (anyone in the room can show it to invite others)
  const invitePanel = (
    <div className="score__container--box dark room-invite">
      <div className="room-invite__qr">
        <QRCodeSVG
          value={window.location.href}
          bgColor="#fff6dc"
          size={256}
          fgColor="#24004a"
          marginSize={2}
          style={{ width: "100%", height: "100%" }}
        />
      </div>
      <button onClick={copyUrl} className="btn btn--sm btn--win mx-auto">
        {roomCode}
      </button>
      <small className="txt-center unguessed">{t("room.scanToJoin")}</small>
      {/* Accounts in the room: invite friends / clans (a notice each) */}
      {canInvite && (
        <button
          type="button"
          className="btn btn--sm btn--cream mx-auto room-invite__friends"
          onClick={() => setInviting(true)}
        >
          {t("invite.button")}
        </button>
      )}
    </div>
  );

  // Players in the room (host and players see the same list)
  // FIESTA: the player who will have the remote
  const fiestaPick = useFiestaStore((s) => s.captainPick);
  const fiestaPlayers = listedPlayers.filter((p) => p.role === "player");
  const fiestaCaptain = fiestaPlayers.some((p) => p.id === fiestaPick) ? fiestaPick : fiestaPlayers[0]?.id;

  const playersPanel = (
    <div className="v-section score__container--box dark player-list room-players">
      {!useTabs && <h2 className="highlight">{t("room.playersList")}</h2>}
      <div className="v-section gap-xs">
        {listedPlayers.length > 0 ? (
          listedPlayers.map((player, index) => (
            <div
              className={`h-section gap-sm f-ai-c player-row ${player.id === playerId ? "player-row--me" : ""}`}
              key={player.id}
            >
              <h3 className="won">{String(index + 1).padStart(2, "0")}</h3>
              <h3 className={player.id === playerId ? "won" : "highlight"}>
                {player.name}
                {player.verified && <UserMark userId={player.user_id} name={player.name} />}
              </h3>
              {presenceReady && (
                <span
                  className={`presence-dot ${online[`${player.role}:${player.id}`] ? "presence-dot--online" : ""}`}
                  title={
                    online[`${player.role}:${player.id}`] ? "Conectado" : "Desconectado"
                  }
                />
              )}
              {isBabel && player.id === captainId ? (
                <span className="captain-badge ml-auto">★ {t("babel.room.captain")}</span>
              ) : isBabel &&
                isHost &&
                (player.role === "player" || player.id === playerId) ? (
                <button
                  type="button"
                  className="btn btn--xs btn--ghost ml-auto captain-make"
                  onClick={() =>
                    useBabelStore.getState().patch({ captainId: player.id })
                  }
                >
                  {t("babel.room.makeCaptain")}
                </button>
              ) : isFiesta && player.role === "player" && player.id === fiestaCaptain ? (
                // FIESTA: who gets the remote (the first one in, unless the
                // main screen picks someone else)
                <span className="captain-badge ml-auto">★ {t("fiesta.room.host")}</span>
              ) : isFiesta && isHost && player.role === "player" ? (
                <button
                  type="button"
                  className="btn btn--xs btn--ghost ml-auto captain-make"
                  onClick={() => useFiestaStore.getState().patch({ captainPick: player.id })}
                >
                  {t("fiesta.room.makeHost")}
                </button>
              ) : (
                <h3 className="unguessed ml-auto">{player.score}</h3>
              )}
              {isHost && player.role === "player" && (
                <KickButton playerId={player.id} name={player.name} />
              )}
            </div>
          ))
        ) : (
          <h3 className="lost txt-center">{t("room.noPlayers")}</h3>
        )}
      </div>
      {isFiesta && fiestaPlayers.length > 0 && <p className="captain-note">★ {t("fiesta.room.hostNote")}</p>}
      {isBabel && (
        <p className="captain-note">
          ★{" "}
          {hostPlays
            ? t("babel.room.captainNoteShared")
            : t("babel.room.captainNote")}
        </p>
      )}
    </div>
  );

  // Everyone on their device: the group's name, so all know their game
  const groupHeading = groupName && (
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
      {roomTab === "invite" ? invitePanel : playersPanel}
    </>
  );

  const startBlock = (
    <div className="v-section gap-sm f-jc-c f-ai-c">
      <button
        className="btn btn--start"
        disabled={!canStart || isStarting}
        onClick={() => void handleStart()}
      >
        {t("room.startGame")}
      </button>
      {/* FIESTA: a practice party first (3 easy games, always the same) */}
      {isFiesta && (
        <button
          type="button"
          className="btn btn--sm btn--ghost"
          disabled={!canStart || isStarting}
          onClick={() => void handleStart(true)}
        >
          {t("fiesta.room.trial")}
        </button>
      )}
      {isFiesta && <small className="txt-center">{t("fiesta.room.trialHint")}</small>}
      {!canStart && (
        <small className="txt-center">{t("room.needPlayer")}</small>
      )}
    </div>
  );

  const joinAction = (
    <div className="screen-actions">
      <button
        className="btn btn--sm mx-auto"
        onClick={handleJoin}
        disabled={!isValidPlayerName(playerName)}
      >
        {t("game.joinRoom")}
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
          <FullscreenButton />
        </div>
        {/* Ribbon on the panel's top edge: what this screen is */}
        <h1
          className={`screen-ribbon room-mode-ribbon room-mode--${gameMode}`}
        >
          {showJoinForm && !isHost
            ? t("room.roomTitle", { code: roomCode })
            : t("room.modeTitle", { mode: t(`modes.${gameMode}`, { defaultValue: gameMode.toUpperCase() }) })}
        </h1>
        {isHost ? (
          <div className="room-lobby">
            {useTabs ? (
              roomTabs
            ) : (
              <div className="room-lobby__split">
                {invitePanel}
                {playersPanel}
              </div>
            )}
            {isFiesta && <FiestaRoomSettings />}
            {isSprint && <SprintKindPicker />}
            {startBlock}
          </div>
        ) : showJoinForm ? (
          <div className="game__room">
            <div className="v-section gap-md f-jc-c">
              <h4 className="highlight">
                INTRODUCE TU NOMBRE
                <br />
                PARA UNIRTE A LA SALA
              </h4>
              <div className="v-section gap-md">
                {isAccount ? (
                  // Account: joins with its own name (change it in the profile)
                  <p className="room-join__name">
                    {playerName}
                    <UserMark userId={myUserId} name={playerName} />
                  </p>
                ) : (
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
                )}
                {!isAccount && (
                  <button
                    type="button"
                    className="access-modal__link mx-auto"
                    onClick={() => setNameModalOpen(true)}
                  >
                    {t("auth.haveAccount")}
                  </button>
                )}
                <small className={`txt-center ${nameError ? "" : "op-0"}`}>
                  {t("gameStart.nameError")}
                </small>
                <small
                  className={`txt-center lost ${joinError ? "" : "op-0"}`}
                >
                  {joinError || ""}
                </small>
              </div>
            </div>
          </div>
        ) : (
          <div className="room-lobby">
            <div className="score__container--box dark room-lobby__status">
              <p className="txt-center">
                {rtRoomState && rtRoomState !== "room"
                  ? t("room.lateWaiting")
                  : t("game.waitingForHost")}
              </p>
            </div>
            {isSprint && sprintKind !== "solo" && (
              <p className="sprint-kind__note">
                <b>{t(`sprint.kinds.${sprintKind}`)}</b> {t(`sprint.kindDesc.${sprintKind}`)}
              </p>
            )}
            <RoomLanguageBar />
            {howtoButton}
            {roomTabs}
          </div>
        )}
        {showJoinForm && !isMobile && joinAction}
      </div>
      {/* Mobile: outside the panel, stuck to the bottom of the screen */}
      {showJoinForm && isMobile && joinAction}
      {inviting && roomCode && (
        <InviteModal code={roomCode} onClose={() => setInviting(false)} />
      )}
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
