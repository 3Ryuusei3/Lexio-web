import GameScreen from "./GameScreen";
import GameStart from "./GameStart";
import GameLoading from "./GameLoading";
// Loaded on demand (and prefetched once the start screen is up)
import {
  BabelChoice,
  BabelEvent,
  BabelFloorScore,
  BabelFloorSummary,
  BabelLifeUsed,
  BabelNextFloor,
  BabelRevealLayer,
  BabelRoomStarting,
  BabelShop,
  BabelSummary,
  FiestaScreen,
  SprintScreen,
  ClansModal,
  GameLobby,
  GameLost,
  GameRoom,
  prefetchScreens,
} from "../lazyScreens";
import useBabelRoom from "../modes/babel/useBabelRoom";
import useArcadeRoom from "../modes/arcade/useArcadeRoom";
import { useTrackGroupSize } from "../modes/groupGoal";
import useFiestaRoom, { useIsFiestaRoom } from "../modes/fiesta/useFiestaRoom";
import useSprint, { useIsSprint } from "../modes/sprint/useSprint";
import useBabelStore from "../store/useBabelStore";
import useBabelReview from "../store/useBabelReview";
import { useResetReview } from "../atoms/BabelReview";
import ConnectionStatus from "../atoms/ConnectionStatus";
import OfflineBadge from "../atoms/OfflineBadge";
import { ToastContainer } from "../atoms/Toast";

import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import GameLogo from "../atoms/GameLogo";
import AccessModal from "../atoms/AccessModal";
import useClanStore from "../store/useClanStore";
import useFriendsStore from "../store/useFriendsStore";
import useSocial from "../hooks/useSocial";
import { clanCodeFrom } from "../services/clans";
import useAuthStore from "../store/useAuthStore";
import ExitConfirmModal from "../atoms/ExitConfirmModal";

import { shouldUseFluidScale } from "../hooks/fluidScale";
import useMobileLayout from "../hooks/useMobileLayout";
import useFitScreen from "../hooks/useFitScreen";

import useFiestaStore from "../store/useFiestaStore";
import useGameStore from "../store/useGameStore";
import useGameFields from "../store/useGameFields";
import { enterStage, leaveStage } from "../store/useStageStore";
import useRoomSync from "../hooks/useRoomSync";
import useHostRunBackup from "../hooks/useHostRunBackup";
import { isGameModeId } from "../modes";
import PageScene from "../atoms/PageScene";
import useGameMusic, { OFFLINE_TUNES } from "../hooks/useGameMusic";
import { downloadMusic } from "../utils/musicDownload";
import backgroundMusic from "../assets/sounds/background.mp3";
import useWakeLock from "../hooks/useWakeLock";
import useBackgroundAudio from "../hooks/useBackgroundAudio";
import { useRoomRealtimeStore } from "../realtime/roomRealtime";
import {
  hasLeftRoom,
  loadRoomSession,
  saveHostProgress,
} from "../realtime/roomSession";
import { requestExit } from "../utils/leaveToHome";
import { fontsReady } from "../utils/fontsReady";
import { markArrivedByLink } from "../utils/howtoSeen";
import usePlayerReady from "../hooks/usePlayerReady";
import useLobbyKeys from "../hooks/useLobbyKeys";

/** The home's logo intro already played (once per session) */
let homeIntroShown = false;

const GamePage = () => {
  const { t } = useTranslation();
  const isMobileLayout = useMobileLayout();
  // Desktop: the board and the lobby always fit the window (no scroll)
  useFitScreen();
  const {
    mode,
    setRoomCode,
    setMode,
    players,
    gameMode,
  } = useGameFields(
    "mode",
    "setRoomCode",
    "setMode",
    "players",
    "gameMode",
  );
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  // Session (account or guest), read once at startup
  const initAuth = useAuthStore((s) => s.init);
  useEffect(() => initAuth(), [initAuth]);

  // Signed in after opening a clan invite as a guest: back to the invite
  const authStatus = useAuthStore((s) => s.status);
  useEffect(() => {
    const clans = useClanStore.getState();
    if (authStatus === "account" && clans.resumeJoin) {
      clans.setResumeJoin(false);
      clans.openJoin(clans.joinCode);
    }
  }, [authStatus]);

  // Clan invite link (/?clan=ABC123): opens its join screen, address cleaned
  const clanParam = searchParams.get("clan");
  useEffect(() => {
    if (!clanParam) return;
    const code = clanCodeFrom(clanParam);
    if (code) useClanStore.getState().openJoin(code);
    const rest = new URLSearchParams(window.location.search);
    rest.delete("clan");
    const query = rest.toString();
    navigate(`${window.location.pathname}${query ? `?${query}` : ""}`, {
      replace: true,
    });
  }, [clanParam, navigate]);
  // Friend link (/?friend=NAME): "Mi usuario" asks to add them
  const friendParam = searchParams.get("friend");
  useEffect(() => {
    if (!friendParam) return;
    const name = friendParam.trim().toUpperCase().slice(0, 40);
    if (name) {
      useFriendsStore.getState().setInvite(name);
      useGameStore.getState().setUserOpen(true);
    }
    const rest = new URLSearchParams(window.location.search);
    rest.delete("friend");
    const query = rest.toString();
    navigate(`${window.location.pathname}${query ? `?${query}` : ""}`, {
      replace: true,
    });
  }, [friendParam, navigate]);

  // Accounts: notices, friends, presence, joining from an invite
  useSocial();
  const { pathname, search } = useLocation();
  // Única suscripción en tiempo real de la sala (multijugador)
  useRoomSync();
  // Host with an account: its game on the server too (to go on elsewhere)
  useHostRunBackup();
  // BABEL in a room: the shared run
  useBabelRoom();
  // INFINITO in a room: the host's run on every device
  useArcadeRoom();
  // INFINITO and BABEL: the goal moves with how many play
  useTrackGroupSize();
  // FIESTA rooms: the party replaces the game, the lobby and the end screens
  useFiestaRoom();
  const isFiestaRoom = useIsFiestaRoom();
  const fiestaScreen =
    isFiestaRoom && (mode === "game" || mode === "lobby" || mode === "lost");
  // SPRINT: its own game and end screens (alone and in a room)
  useSprint();
  const sprintScreen = useIsSprint() && (mode === "game" || mode === "lost");
  const fiestaHost = useGameStore((s) => s.role) === "host";
  // The start screen's music goes on in the room's waiting room: it changes
  // to the game's at the countdown
  // (never on the phones of a room: the host's screen has the sound)
  // The screen stays on from the waiting room to the end
  useWakeLock(mode !== "start");
  const musicVolume = useGameStore((s) => s.volume);
  const roomPhone = useGameStore((s) => s.players === "multi" && s.role === "player");
  useBackgroundAudio(musicVolume, (mode === "start" || mode === "room") && !roomPhone);
  // Quiet music during the rounds and between them
  // (each mode its tune, fuller the higher the level)
  const partyOver = useFiestaStore((s) => s.phase === "podium");
  useGameMusic(mode !== "start" && mode !== "lost" && mode !== "room" && !(isFiestaRoom && partyOver));
  // A room's main screen (when the host doesn't play) from the moment it's created, the waiting room
  // too: one stage, the same layout as on a TV, and on phones on its side
  const roomCodeNow = useGameStore((s) => s.roomCode);
  const hostPlaysChoice = useGameStore((s) => s.hostPlays);
  const isMainScreen =
    fiestaHost && players === "multi" && !!roomCodeNow && !hostPlaysChoice;
  useLayoutEffect(() => {
    if (!isMainScreen) return;
    enterStage();
    return leaveStage;
  }, [isMainScreen]);
  const babelPhase = useBabelStore((s) => s.phase);
  const isBabelRoom = players === "multi" && gameMode === "babel";
  // BABEL between floors: a screen already passed, looked at again (this
  // device only); it closes when the run moves on
  useResetReview();
  const reviewView = useBabelReview((s) => s.view);
  const betweenFloors =
    gameMode === "babel" &&
    ((isBabelRoom && mode === "lobby") ||
      ["choice", "floor", "next", "shop", "event"].includes(mode));
  // (each its own key: a screen looked at again comes in as a new one)
  const reviewScreen = !betweenFloors ? null : reviewView === "score" ? (
    <BabelFloorScore key="review-score" review />
  ) : reviewView === "summary" ? (
    <BabelFloorSummary key="review-summary" review />
  ) : reviewView === "choice" ? (
    <BabelChoice key="review-choice" review />
  ) : null;
  const rtRoundId = useRoomRealtimeStore((s) => s.round?.id ?? 0);
  // En multi, cada ronda monta un GameScreen nuevo aunque se salte el lobby
  const gameScreenKey = players === "multi" ? `round-${rtRoundId}` : "single";

  // Desktop, between rounds: Enter / ← → move through the screens
  useLobbyKeys(["lobby", "choice", "floor", "next", "shop", "event", "life"].includes(mode) && !fiestaScreen);

  const roomId = searchParams.get("id");
  // Opens the room of the address only when the address changes to it (a
  // link, a reload, a new room). Not when the screen goes back to "start"
  // while the old address is still there (leaving the room).
  const handledRoomRef = useRef<string | null>(null);
  useEffect(() => {
    if (!roomId) {
      handledRoomRef.current = null;
      return;
    }
    if (handledRoomRef.current === roomId || mode !== "start") return;
    handledRoomRef.current = roomId;
    // (no LEXIO cover for whoever comes in through a room's link or QR)
    markArrivedByLink();

    // ¿Ya estaba en esta sala (recarga / reabrir enlace)? Recuperamos su
    // identidad; useRoomSync lo lleva a la pantalla que toque.
    const session = loadRoomSession(roomId);
    if (!session && hasLeftRoom(roomId)) {
      // Old link to a room we left (browser back): stay on the start screen
      navigate("/", { replace: true });
      return;
    }
    setRoomCode(roomId);
    if (session) {
      const s = useGameStore.getState();
      s.setPlayerName(session.name);
      s.setRole(session.role ?? "player");
      s.setPlayers("multi");
      s.setRoomId(session.roomId);
      s.setPlayerId(session.playerId);
      if (session.gameMode && isGameModeId(session.gameMode)) s.setGameMode(session.gameMode);
      if (session.role === "host" && session.hostPlays !== undefined) s.setHostPlays(session.hostPlays);
      if (session.role === "host" && session.progress) {
        const p = session.progress;
        s.setLevel(p.level);
        s.setTotalPoints(p.totalPoints);
        s.setNumberOfRounds(p.numberOfRounds);
        s.setNumberOfPerfectRounds(p.numberOfPerfectRounds);
        s.setGameTime(p.gameTime);
      }
    }
    setMode("room");
  }, [roomId, mode, setRoomCode, setMode, navigate]);

  // Host: keep the run progress with the saved session (survives a reload)
  const progressRole = useGameStore((s) => s.role);
  const progressCode = useGameStore((s) => s.roomCode);
  const level = useGameStore((s) => s.level);
  const totalPoints = useGameStore((s) => s.totalPoints);
  const numberOfRounds = useGameStore((s) => s.numberOfRounds);
  const numberOfPerfectRounds = useGameStore((s) => s.numberOfPerfectRounds);
  const gameTime = useGameStore((s) => s.gameTime);
  useEffect(() => {
    if (players !== "multi" || progressRole !== "host" || !progressCode) return;
    saveHostProgress(progressCode, {
      level,
      totalPoints,
      numberOfRounds,
      numberOfPerfectRounds,
      gameTime,
    });
  }, [
    players,
    progressRole,
    progressCode,
    level,
    totalPoints,
    numberOfRounds,
    numberOfPerfectRounds,
    gameTime,
  ]);

  // Browser / gesture "back" outside the start screen does what our back
  // button does (asks first when leaving would lose something), instead of
  // showing a screen that no longer makes sense
  const awayFromStart = mode !== "start";
  useEffect(() => {
    if (!awayFromStart) return;
    const guard = () => window.history.pushState({ lexioGuard: true }, "");
    guard();
    const onPop = () => {
      guard();
      requestExit(navigate);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [awayFromStart, navigate]);

  // Address follows the screen: "/" on the start screen, "/game" otherwise.
  // A room link (/game?id=CODE) stays as is while it opens the room.
  useEffect(() => {
    const onStart = mode === "start" && !roomId;
    if (onStart && pathname !== "/") {
      navigate("/", { replace: true });
    } else if (!onStart && pathname !== "/game") {
      navigate(`/game${search}`, { replace: true });
    }
  }, [mode, roomId, pathname, search, navigate]);

  const isScaled = shouldUseFluidScale();
  // (the first visit's home keeps the logo in the middle)
  const { ready: playerReady } = usePlayerReady();
  const welcomeHome = !playerReady && authStatus !== "needsName";

  // Home, the first time it shows this session (desktop and phones): the
  // logo's intro (it ends on its own; a tap or a key skips it)
  const [homeIntro, setHomeIntro] = useState(
    () => !homeIntroShown && mode === "start",
  );
  // It waits (paused on its first frame: the big logo alone) until the page
  // is really on screen: fonts and the rest loaded, and painted. On phones,
  // and above all in the installed app behind its launch screen, the intro
  // used to be over before the first frame was seen.
  const [introRunning, setIntroRunning] = useState(false);
  useEffect(() => {
    if (!homeIntro) return;
    homeIntroShown = true;
    let cancelled = false;
    let timer = 0;
    const end = () => setHomeIntro(false);
    const run = () => {
      if (cancelled) return;
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (cancelled) return;
          setIntroRunning(true);
          timer = window.setTimeout(end, 3000);
        }),
      );
    };
    const loaded =
      document.readyState === "complete"
        ? Promise.resolve()
        : new Promise<void>((resolve) =>
            window.addEventListener("load", () => resolve(), { once: true }),
          );
    const cap = new Promise<void>((resolve) =>
      window.setTimeout(resolve, 2500),
    );
    void Promise.race([Promise.all([loaded, fontsReady]), cap]).then(run);
    window.addEventListener("pointerdown", end, { once: true });
    window.addEventListener("keydown", end, { once: true });
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", end);
      window.removeEventListener("keydown", end);
    };
  }, [homeIntro]);

  // The clans' window: loaded the first time it opens
  const clansOpen = useClanStore((s) => s.open);
  const [clansEverOpen, setClansEverOpen] = useState(false);
  useEffect(() => {
    if (clansOpen) setClansEverOpen(true);
  }, [clansOpen]);

  // The rest of the screens, in the background once the start screen (and
  // its intro) is up
  useEffect(() => {
    if (!homeIntro) prefetchScreens();
  }, [homeIntro]);
  // …and with the sound on, the music, for playing with no connection
  const wantsMusic = !homeIntro && musicVolume > 0 && !roomPhone;
  useEffect(() => {
    if (wantsMusic) void downloadMusic([backgroundMusic, ...OFFLINE_TUNES]);
  }, [wantsMusic]);

  return (
    <main className={homeIntro && !introRunning ? "intro-waiting" : undefined}>
      <PageScene />
      {players === "multi" && <ConnectionStatus />}
      {/* No connection: said on the home and the end screen (not mid-game) */}
      {(mode === "start" || mode === "lost") && <OfflineBadge />}
      <ToastContainer />
      <AccessModal />
      {clansEverOpen && (
        <Suspense fallback={null}>
          <ClansModal />
        </Suspense>
      )}
      <ExitConfirmModal />
      {/* Start screen (desktop): big logo with the tagline under it. While
          playing, the game bar takes the logo's place. (Same logo in the
          countdown: it stays, a bit higher, with the mode's sign under it) */}
      {/* (FIESTA: the main screen has the whole TV; phones keep the logo) */}
      {mode === "game" || (fiestaScreen && fiestaHost) ? null : !isMobileLayout && (mode === "start" || mode === "loading") ? (
        <GameLogo
          large
          width={320}
          tagline={t("gameStart.nameAndDifficulty")}
          docked
          intro={homeIntro && mode === "start"}
        />
      ) : (
        // Phones: the home's intro too (the tagline only while it plays)
        <GameLogo
          large={isScaled}
          aside={mode === "start" && !welcomeHome}
          tagline={
            homeIntro && mode === "start"
              ? t("gameStart.nameAndDifficulty")
              : undefined
          }
          intro={homeIntro && mode === "start"}
        />
      )}
      <div className="container pos-rel">
        <Suspense fallback={null}>
          {reviewScreen ? (
            reviewScreen
          ) : fiestaScreen ? (
            <FiestaScreen />
          ) : sprintScreen ? (
            <SprintScreen />
          ) : mode === "start" ? (
            <GameStart />
          ) : mode === "game" ? (
            <GameScreen key={gameScreenKey} />
          ) : mode === "lost" ? (
            gameMode === "babel" ? (
              <BabelSummary />
            ) : (
              <GameLost />
            )
          ) : isBabelRoom && mode === "lobby" ? (
            // Between floors in a room: the screen comes from the shared run
            babelPhase === "choice" ? (
              <BabelChoice />
            ) : babelPhase === "score" ? (
              <BabelFloorScore />
            ) : babelPhase === "summary" ? (
              <BabelFloorSummary />
            ) : babelPhase === "next" ? (
              <BabelNextFloor />
            ) : babelPhase === "shop" ? (
              <BabelShop />
            ) : babelPhase === "event" ? (
              <BabelEvent />
            ) : babelPhase === "life" ? (
              <BabelLifeUsed />
            ) : (
              <BabelRoomStarting />
            )
          ) : mode === "choice" ? (
            <BabelChoice />
          ) : mode === "floor" ? (
            babelPhase === "score" ? (
              <BabelFloorScore />
            ) : (
              <BabelFloorSummary />
            )
          ) : mode === "next" ? (
            <BabelNextFloor />
          ) : mode === "shop" ? (
            <BabelShop />
          ) : mode === "event" ? (
            <BabelEvent />
          ) : mode === "life" ? (
            <BabelLifeUsed />
          ) : mode === "loading" ? (
            <GameLoading />
          ) : mode === "room" ? (
            <GameRoom />
          ) : (
            <GameLobby />
          )}
        </Suspense>
        {/* (on its own: a screen still loading would hide it, and the tower's
            animation covers just that change of screen) */}
        <Suspense fallback={null}>
          {/* Rooms: the chest / the hammer on every screen */}
          {isBabelRoom && <BabelRevealLayer />}
          {/* Alone: only what a relic does (the shop shows its own) */}
          {gameMode === "babel" && !isBabelRoom && <BabelRevealLayer relicOnly />}
        </Suspense>
      </div>
    </main>
  );
};

export default GamePage;
