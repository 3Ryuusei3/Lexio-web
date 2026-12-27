import { Fragment, Suspense, useState, useEffect, useLayoutEffect, useCallback, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";

import TopScores from "../atoms/TopScores";
import { HistoryScreen, ModeOnboarding, UserNoticesBox, UserSection } from "../lazyScreens";
import useUserSubview from "../store/useUserSubview";
import {
  cameByLink,
  highlightHowto,
  isHowtoMode,
  shouldOfferHowto,
  type HowtoMode,
} from "../utils/howtoSeen";
import DifficultySelector from "../atoms/DifficultySelector";
import DailyChallengeInfo from "../atoms/DailyChallengeInfo";
import HomeWelcome from "../atoms/HomeWelcome";
import WelcomeModes from "../atoms/WelcomeModes";

import useRandomWords from "../hooks/useRandomWords";
import useSetMechanics from "../hooks/useSetMechanics";
import useDailyChallenge from "../hooks/useDailyChallenge";
import useRoomManager from "../hooks/useRoomManager";
import useMobileLayout from "../hooks/useMobileLayout";

import useGameStore from "../store/useGameStore";
import useGameFields from "../store/useGameFields";
import { usePageScene } from "../store/usePageScene";
import { resetArcadeRun } from "../store/useArcadeStore";
import useAuthStore from "../store/useAuthStore";
import { showToast } from "../atoms/Toast";
import { primeMobileKeyboard } from "../utils/mobileKeyboard";
import GameSound from "../atoms/GameSound";
import FullscreenButton from "../atoms/FullscreenButton";
import PlayersSelector, { type StartMode } from "../atoms/PlayersSelector";
import QrScannerModal from "../atoms/QrScannerModal";
import UserBadge from "../atoms/UserBadge";
import WelcomeLanguage from "../atoms/WelcomeLanguage";
import usePlayerReady from "../hooks/usePlayerReady";
import HelpButton from "../atoms/HelpButton";
import InstallModal from "../atoms/InstallModal";
import { prefetchRankings } from "../services/rankingCache";
import WordFeedbackModal from "../atoms/WordFeedbackModal";
import useJoinRoom from "../hooks/useJoinRoom";
import { saveRoomSession, unmarkRoomLeft } from "../realtime/roomSession";
import { isInstalledPwa } from "../utils/pwa";

import Difficulty from "../types/Difficulty";
import { getMode, useActiveMode } from "../modes";
import type { GameModeId } from "../modes/types";
import { startBabelRun } from "../modes/babel/controller";
import {
  SavedGameEndModal,
  SavedGamePanel,
  SavedPickModal,
  useResumeSavedGame,
} from "../atoms/SavedGame";
import {
  ensureSavedGames,
  getSavedGame,
  isPausableMode,
  refreshSavedGames,
  useSavedGame,
} from "../utils/savedGame";
import { isValidPlayerName } from "../utils";
import { savedWhere } from "../utils/savedGameInfo";
import ModePicker, { ModeHeader } from "../atoms/ModePicker";
import { MODE_SYMBOL } from "../atoms/modeSymbols";
import HomeNav, { type HomeTab } from "../atoms/HomeNav";
import RoomCodeField, { ROOM_CODE_LENGTH } from "../atoms/RoomCodeField";
import RoomsHome from "../atoms/RoomsHome";
import { RejoinModal } from "../atoms/RejoinRoom";
import useRejoinCheck from "../hooks/useRejoinCheck";
import useRejoinStore, {
  leavePreviousRooms,
  resumeAsHost,
  type OpenRoom,
} from "../store/useRejoinStore";
import RankingHome, { RankingDifficulties } from "../atoms/RankingHome";
import ClassicModeModal, { ClassicModeInfo } from "../atoms/ClassicModeModal";
import useSlideIn from "../hooks/useSlideIn";
import GroupNameModal from "../atoms/GroupNameModal";
import PlayAsPicker from "../atoms/PlayAsPicker";
import SprintKindPicker from "../atoms/SprintKindPicker";
import useSprintStore, { type SprintRoomKind } from "../store/useSprintStore";
import RoomLanguagePicker from "../atoms/RoomLanguagePicker";
import type { Language } from "../i18n/config";
import { inviteToRoom } from "../services/notifications";
import useClanStore from "../store/useClanStore";
import FiestaOptions, {
  FiestaGroupField,
  FiestaJoinHelp,
  FiestaPhoneHostModal,
} from "./fiesta/FiestaRoomOptions";
import { preloadSfx, sfx, type SfxName } from "../utils/sfx";
import { isOnline, useOnline } from "../utils/online";
import {
  setGameLanguage,
  setRoomLanguage,
  useOwnPlayLanguage,
  usePlayLanguage,
} from "../i18n/playLanguage";

/** The sound of each mode when it is picked on the start screen */
const MODE_SOUND: Partial<Record<GameModeId, SfxName>> = {
  arcade: "modeArcade",
  infinite: "modeClassic",
  daily: "modeDaily",
  babel: "modeBabel",
  fiesta: "modeFiesta",
  sprint: "speedUp",
};

/** The difficulty's tap: higher the harder */
const DIFFICULTY_RATE: Partial<Record<Difficulty, number>> = {
  kids: 0.9,
  easy: 1,
  medium: 1.12,
  hard: 1.26,
};

/** Modes that can be played in a room */
const ROOM_MODES: GameModeId[] = ["arcade", "infinite", "babel", "fiesta", "sprint"];
/** Only in a room, and always with a main screen (FIESTA) */
const ROOM_ONLY: GameModeId[] = ["fiesta"];
/** SPRINT's ways of playing in a room */
const SPRINT_KINDS: SprintRoomKind[] = ["versus", "coop"];

/** The mode was picked once this session: home opens on its menu */
let modePickedThisSession = false;

/** Modes whose "cómo se juega" already opened on its own this session */
const howtoAutoShown = new Set<string>();

export default function GameStart() {
  const {
    playerName,
    setNameModalOpen,
    hostPlays,
    setHostPlays,
    groupName,
    setGroupName,
    setMode,
    gameMechanics,
    level,
    setLevel,
    setGameDifficulty,
    gameDifficulty,
    volume,
    players,
    setPlayers,
    setRoomCode,
    setRole,
    setRoomId,
    setPlayerId,
    setTotalPoints,
    setGameMechanics,
    setGameTime,
    setNumberOfPerfectRounds,
    setNumberOfRounds,
    setLevelsToAdvance,
    setPreviousRoundsWords,
    gameMode,
    setGameMode,
  } = useGameFields(
    "playerName",
    "setNameModalOpen",
    "hostPlays",
    "setHostPlays",
    "groupName",
    "setGroupName",
    "setMode",
    "gameMechanics",
    "level",
    "setLevel",
    "setGameDifficulty",
    "gameDifficulty",
    "volume",
    "players",
    "setPlayers",
    "setRoomCode",
    "setRole",
    "setRoomId",
    "setPlayerId",
    "setTotalPoints",
    "setGameMechanics",
    "setGameTime",
    "setNumberOfPerfectRounds",
    "setNumberOfRounds",
    "setLevelsToAdvance",
    "setPreviousRoundsWords",
    "gameMode",
    "setGameMode",
  );
  const [howToPlayModal, setHowToPlayModal] = useState(false);
  const [howToEverOpen, setHowToEverOpen] = useState(false);
  useEffect(() => {
    if (howToPlayModal) setHowToEverOpen(true);
  }, [howToPlayModal]);
  // Joining a room with its code (or its QR, in the app): on the home (the
  // phones' SALAS, the desktop's strip) or in FIESTA's menu (joinMode)
  const [joinMode, setJoinMode] = useState(false);
  const [joinCode, setJoinCode] = useState("");
  const [codeError, setCodeError] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  // Phones, in the browser: "Descargar" explains how to install the app
  const [installOpen, setInstallOpen] = useState(false);
  const [classicOpen, setClassicOpen] = useState(false);
  const { join, joining, joinError, setJoinError } = useJoinRoom();
  // Installed app: the phone's camera app would open the QR link in the
  // browser, outside the app, so we offer an in-app scanner instead
  const [canScanQr] = useState(isInstalledPwa);
  // (FIESTA is only played in a room: coming back from one with "solo"
  // remembered showed solo's difficulties, which it doesn't have)
  const startMode: StartMode = joinMode
    ? "join"
    : players === "multi" || ROOM_ONLY.includes(gameMode)
      ? "multi"
      : "single";

  // FIESTA on phones: two steps (difficulty and group, then the party's
  // options and "crear sala")
  const [fiestaStep, setFiestaStep] = useState<1 | 2>(1);
  // FIESTA on phones: "this phone will be the main screen" before creating
  const [phoneHostWarn, setPhoneHostWarn] = useState(false);
  // Home in two steps: first the mode, then its menu
  const [homeStep, setHomeStep] = useState<"modes" | "menu">(() =>
    modePickedThisSession || players === "multi" ? "menu" : "modes",
  );
  // Phones: which of the home's screens (the bottom menu; YO is userOpen)
  const [homeTab, setHomeTab] = useState<Exclude<HomeTab, "user">>("play");
  // (YO tapped again inside one of its sections: back to its list)
  const [userKey, setUserKey] = useState(0);
  // The daily challenge is a mode (remembered, like the difficulty)
  const isDailyChallengeSelected = gameMode === "daily";
  const isMobileUa = useMobileLayout();
  // SPRINT in a room: each for themselves or all together
  const sprintKind = useSprintStore((s) => s.roomKind);
  const sprintRoom = gameMode === "sprint" && players === "multi";
  const showInstall = isMobileUa && !isInstalledPwa();
  const { t } = useTranslation();
  // No connection: no rooms, no FIESTA (see needsConnection)
  const online = useOnline();
  const ownLanguage = useOwnPlayLanguage();
  // Alone: the next game's words language, for that game only (the player's
  // own stays: back on the home, it's that again); a whole row, or small
  // beside "jugar como"
  const soloLanguagePicker = (row: boolean) => (
    <RoomLanguagePicker
      row={row}
      value={playLanguage === "en" ? "en" : "es"}
      onChange={(lang) => setGameLanguage(lang === ownLanguage ? null : lang)}
    />
  );

  // Rankings of every difficulty loaded in the background: switching between
  // them (or opening the ranking) shows them at once
  const playLanguage = usePlayLanguage();
  useEffect(() => {
    prefetchRankings(playLanguage);
  }, [playLanguage]);
  // Back home after a room in another language, or a game in another one:
  // the player's own again
  useEffect(() => {
    setRoomLanguage(null);
    setGameLanguage(null);
  }, []);
  // (and back on the mode picker: the pick was for that mode's game)
  useEffect(() => {
    if (homeStep === "modes") setGameLanguage(null);
  }, [homeStep]);
  // A new room's language (its words): the player's own unless changed
  const [roomLang, setRoomLang] = useState<Language | null>(null);
  const newRoomLanguage: Language = roomLang ?? (playLanguage === "en" ? "en" : "es");
  const roomLanguagePicker = (
    <RoomLanguagePicker value={newRoomLanguage} onChange={setRoomLang} />
  );
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  void searchParams;
  const roomManager = useRoomManager();

  // Función para resetear el estado del juego
  const resetGameState = () => {
    setLevel(1);
    setTotalPoints(0);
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

  const {
    dailyChallenge,
    loading: loadingChallenge,
    failed: challengeFailed,
    dailyResult,
    alreadyPlayed,
    playedCheck,
    loadDailyChallenge,
    startDailyChallenge,
  } = useDailyChallenge();

  useEffect(() => {
    if (isDailyChallengeSelected && !dailyChallenge && !loadingChallenge && !challengeFailed) {
      loadDailyChallenge();
    }
  }, [
    isDailyChallengeSelected,
    dailyChallenge,
    loadingChallenge,
    challengeFailed,
    loadDailyChallenge,
  ]);

  // Playing as a clan (or back as oneself): has that name played today?
  const soloClan = useGameStore((s) => s.soloClan);
  const soloClanSeen = useRef(soloClan);
  useEffect(() => {
    if (soloClanSeen.current === soloClan) return;
    soloClanSeen.current = soloClan;
    if (dailyChallenge) void loadDailyChallenge();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soloClan]);

  const activeMode = useActiveMode();
  useSetMechanics(gameMechanics, level, activeMode.generatesMechanics);
  useRandomWords(gameDifficulty, players === "multi");

  // The modes' sounds, ready for the first tap
  useEffect(() => {
    if (volume > 0)
      preloadSfx(...(Object.values(MODE_SOUND) as SfxName[]), "pick", "howto");
  }, [volume]);

  // The name is asked once (header user button to change it)
  // Account, or guest with a valid name that isn't an account's
  const { ready: hasValidName } = usePlayerReady();
  // No player yet: the modes step shows the welcome (how to come in) instead
  // of opening the window over the intro; in a mode's menu, the window
  const authStatus = useAuthStore((s) => s.status);
  const welcome = !hasValidName && authStatus !== "needsName";
  useEffect(() => {
    if (!hasValidName && homeStep !== "modes") setNameModalOpen(true);
  }, [hasValidName, homeStep, setNameModalOpen]);

  const [groupModalOpen, setGroupModalOpen] = useState(false);
  // The games put aside (the database's): read on the home and again when
  // the player signs in or out
  useEffect(() => {
    if (authStatus !== "loading") void refreshSavedGames();
  }, [authStatus]);
  // ABANDONAR PARTIDA (the menu's saved game): how, asked in a window
  const [savedEndOpen, setSavedEndOpen] = useState(false);
  // SEGUIR with INFINITO's and CLÁSICO's both saved: which one
  const [savedPickOpen, setSavedPickOpen] = useState(false);
  const { busy: resumeBusy, resume: resumeSaved } = useResumeSavedGame();

  /** groupName: the one just typed in its window (rooms without a main
   *  screen ask for it every time, the last one written) */
  const handleSubmit = async (opts?: { groupName?: string }) => {
    if (!hasValidName) {
      setNameModalOpen(true);
      return;
    }

    // A mode with a game saved: no new one (its menu shows that game; this
    // only happens before the saved games were read)
    if (players === "single") {
      await ensureSavedGames();
      if (getSavedGame(gameMode)) return;
    }

    if (players === "single" && gameMode === "babel") {
      primeMobileKeyboard();
      startBabelRun();
      return;
    }

    if (players === "single" && isDailyChallengeSelected) {
      // Still loading today's challenge: nothing to start yet
      if (!dailyChallenge) return;
      primeMobileKeyboard();
      startDailyChallenge();
      return;
    }

    if (players === "single" && !ROOM_ONLY.includes(gameMode)) {
      // Same tap opens the keyboard on iOS (see primeMobileKeyboard)
      primeMobileKeyboard();
      // A new game from level 1 (also after leaving one halfway)
      resetGameState();
      setMode("loading");
    } else {
      // (the button says so already; a tap that got through anyway)
      if (!isOnline()) {
        showToast(t("offline.roomsNeedConnection"), "error");
        return;
      }
      resetGameState();

      // Everyone plays on their device: the game needs a group name (the
      // host plays with its own name), asked in a window
      const group = opts?.groupName ?? groupName;
      // (FIESTA's is optional, on its own menu)
      if (hostPlays && !ROOM_ONLY.includes(gameMode) && (!opts?.groupName || !isValidPlayerName(group))) {
        setGroupModalOpen(true);
        return;
      }

      const roomCode = roomManager.generateRoomCode();
      setRoomCode(roomCode);
      // The room plays in the language picked: so does its host while in it
      // (back to its own on leaving, see setRoomLanguage)
      setRoomLanguage(newRoomLanguage !== playLanguage ? newRoomLanguage : null);

      const result = await roomManager.createRoom(
        roomCode,
        playerName,
        // (FIESTA has no difficulty: its words are its own)
        ROOM_ONLY.includes(gameMode) ? "easy" : gameDifficulty,
        // FIESTA: the group's name is optional (the TV shows it)
        ROOM_ONLY.includes(gameMode)
          ? isValidPlayerName(groupName)
            ? groupName
            : undefined
          : hostPlays
            ? group
            : undefined,
        ROOM_MODES.includes(gameMode) ? gameMode : "infinite",
      );

      if (result.error || !result.data) setRoomLanguage(null);
      if (!result.error && result.data) {
        // (whatever room it was in, or solo game halfway, is over)
        await leavePreviousRooms(roomCode);
        if (players !== "multi") setPlayers("multi");
        setRole("host");
        setRoomId(result.data.roomId);
        setPlayerId(result.data.playerId);
        // Remembered so a reload brings the host back to its room
        saveRoomSession({
          code: roomCode,
          roomId: result.data.roomId,
          playerId: result.data.playerId,
          name: playerName,
          role: "host",
        });
        unmarkRoomLeft(roomCode);
        navigate(`/game?id=${roomCode}`);
        // From the clan's page ("JUGAR CON EL CLAN"): the whole clan is
        // invited straight away (those not playing get a notice)
        if (
          clanRoom &&
          hostPlays &&
          group.toUpperCase() === clanRoom.toUpperCase()
        ) {
          const clan = useClanStore
            .getState()
            .clans?.find(
              (c) => c.name.toUpperCase() === clanRoom.toUpperCase(),
            );
          if (clan) void inviteClan(roomCode, clan.id, clan.name);
        }
      } else {
        showToast(t("gameStart.createError"), "error");
      }
    }
  };

  // A clan's page asked for a room with the clan: everyone on their device,
  // the clan as the group name; first the mode and the difficulty (the mode
  // picker), then "crear sala" asks the group with the clan already picked
  const clanPlay = useClanStore((s) => s.playRequest);
  // The clan whose room is being prepared (until a mode without rooms is
  // picked or the room is made)
  const [clanRoom, setClanRoom] = useState<string | null>(null);
  useEffect(() => {
    if (!clanPlay) return;
    useClanStore.getState().requestPlay(null);
    setClanRoom(clanPlay);
    setJoinMode(false);
    setGroupName(clanPlay);
    setHomeStep("modes");
    setHomeTab("play");
    // (asked from the clan's page in "Mi usuario")
    useGameStore.getState().setUserOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clanPlay]);

  const inviteClan = async (code: string, clanId: string, name: string) => {
    try {
      const res = await inviteToRoom(code, [], [clanId]);
      if (res.sent > 0)
        showToast(
          t("invite.clanSent", { count: res.sent, name }),
          "success",
          3000,
        );
    } catch {
      /* the room's INVITAR AMIGOS is still there */
    }
  };

  const handleModeChange = (mode: StartMode) => {
    // Rooms: only the modes that have them
    if (mode === "multi" && !ROOM_MODES.includes(gameMode))
      setGameMode("infinite");
    setJoinMode(mode === "join");
    setPlayers(mode === "multi" ? "multi" : "single");
    if (mode === "multi" && isMobileUa && !ROOM_ONLY.includes(gameMode))
      setHostPlays(true);
    setCodeError(false);
    setJoinError(null);
  };

  const joinWithCode = async (rawCode: string) => {
    const code = rawCode.trim().toUpperCase();
    const codeValid = roomManager.validateRoomCode(code);
    setCodeError(!codeValid);
    if (!codeValid) return;
    if (!hasValidName) {
      setNameModalOpen(true);
      return;
    }
    if (!isOnline()) {
      showToast(t("offline.roomsNeedConnection"), "error");
      return;
    }

    const joined = await join(code, playerName);
    // The room screen takes it from here (identity is saved by useJoinRoom)
    if (joined) navigate(`/game?id=${code}`);
  };

  // The room it was in, still open: back to it (see useRejoinStore)
  useRejoinCheck();
  const openRoom = useRejoinStore((s) => s.room);
  const askingRoom = useRejoinStore((s) => s.asking);
  const backToRoom = async (room: OpenRoom) => {
    if (!isOnline()) {
      showToast(t("offline.roomsNeedConnection"), "error");
      return;
    }
    if (room.role === "host") {
      const ok = await resumeAsHost(room).catch(() => false);
      if (!ok) showToast(t("rejoin.error"), "error");
      return;
    }
    if (await join(room.code, playerName, true)) navigate(`/game?id=${room.code}`);
    // (over meanwhile: the reason shows by the code's field)
    else void useRejoinStore.getState().check();
  };

  const handleScannedCode = useCallback(
    (code: string) => {
      setScannerOpen(false);
      setJoinCode(code);
      void joinWithCode(code);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [playerName],
  );

  const getButtonText = () => {
    if (isDailyChallengeSelected) {
      return t(alreadyPlayed ? "gameStart.practiceDaily" : "gameStart.startDaily");
    }
    // FIESTA: no difficulty to say
    if (gameMode === "fiesta") return t("fiesta.home.create");
    const difficultyLabel = t(`difficulties.${gameDifficulty}`);
    if (gameMode === "babel" && players === "single") {
      return t("gameStart.startBabel", { difficulty: difficultyLabel });
    }
    if (players === "multi") {
      return t("common.startMultiplayer", { difficulty: difficultyLabel });
    } else {
      return t("common.start", { difficulty: difficultyLabel });
    }
  };

  const handleDailyChallenge = async () => {
    if (!hasValidName) {
      setNameModalOpen(true);
      return;
    }

    setGameMode("daily");
    if (!dailyChallenge) await loadDailyChallenge();
  };

  const handleDifficultyChange = (difficulty: Difficulty) => {
    // A small wooden tap, higher the harder
    if (difficulty !== gameDifficulty || gameMode === "daily") {
      sfx("pick", { volume: 0.45, rate: DIFFICULTY_RATE[difficulty] ?? 1 });
    }
    setGameDifficulty(difficulty);
    // BABEL keeps its mode; from the daily challenge back to INFINITO
    if (gameMode === "daily") setGameMode("arcade");
  };

  const handleGameModeChange = (next: GameModeId) => {
    if (next === "daily") void handleDailyChallenge();
    else setGameMode(next);
  };

  // First step: today's challenge loaded, to tag it when not played yet
  useEffect(() => {
    if (
      homeStep === "modes" &&
      hasValidName &&
      !dailyChallenge &&
      !loadingChallenge
    ) {
      void loadDailyChallenge();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [homeStep, hasValidName]);

  const openMenu = () => {
    modePickedThisSession = true;
    setHomeStep("menu");
  };
  const pickMode = (next: GameModeId) => {
    if (next === "daily" && !hasValidName) {
      setNameModalOpen(true);
      return;
    }
    // Each mode has its sound when picked here (not when options change)
    const modeSound = MODE_SOUND[next];
    if (modeSound) sfx(modeSound);
    // Preparing a clan's room: the mode picked, as a room where everyone
    // plays on their device (the clan is the group)
    if (clanRoom && ROOM_MODES.includes(next) && !ROOM_ONLY.includes(next)) {
      // (the mode last: handleModeChange reads the one before)
      handleModeChange("multi");
      handleGameModeChange(next);
      setHostPlays(true);
      openMenu();
      return;
    }
    setClanRoom(null);
    // Room-only modes (FIESTA): straight to the room's options (to join one,
    // phones have SALAS in the bottom menu; from a phone, all on phones)
    if (ROOM_ONLY.includes(next)) {
      handleModeChange("multi");
      handleGameModeChange(next);
      setHostPlays(isMobileUa);
      openMenu();
      return;
    }
    handleModeChange("single");
    // INFINITO's tile with only a CLÁSICO game saved: straight to CLÁSICO
    // (its tile shows that game too)
    handleGameModeChange(
      next === "arcade" && !getSavedGame("arcade") && getSavedGame("infinite") ? "infinite" : next,
    );
    openMenu();
  };
  // Phones, SALAS: a room of that mode, straight to its options
  const createRoomOf = (next: GameModeId) => {
    const modeSound = MODE_SOUND[next];
    if (modeSound) sfx(modeSound);
    handleModeChange("multi");
    handleGameModeChange(next);
    // (FIESTA from a computer: it is the main screen, unless it says no)
    setHostPlays(!ROOM_ONLY.includes(next) || isMobileUa);
    openMenu();
  };
  const backToModes = () => {
    handleModeChange("single");
    setHomeStep("modes");
  };

  const rankingDifficulty: Difficulty = isDailyChallengeSelected
    ? "daily"
    : gameDifficulty;

  // Desktop, INFINITO's menu: the CLÁSICO tab (what it is, and the way to it)
  const [classicTabOn, setClassicTabOn] = useState(false);
  const classicTab = classicTabOn && !isMobileUa && gameMode === "arcade" && !joinMode;
  // SOLO in a mode with a game saved: that game instead of a new one
  const savedHere = useSavedGame(
    players === "single" && !joinMode && !classicTab && isPausableMode(gameMode) ? gameMode : null,
  );
  // …and whatever the tab, where it is (the header's drawing)
  const savedOfMode = useSavedGame(isPausableMode(gameMode) ? gameMode : null);
  // Phones, CLÁSICO's menu: its ranking as one more tab (it isn't in the
  // bottom menu's RANKING)
  const [classicRankingOn, setClassicRankingOn] = useState(false);
  const classicRanking =
    classicRankingOn && isMobileUa && gameMode === "infinite" && homeStep !== "modes" && !joinMode;
  useEffect(() => {
    setClassicTabOn(false);
    setClassicRankingOn(false);
  }, [gameMode, homeStep]);
  const panelMode: StartMode | "classic" = classicTab ? "classic" : startMode;
  // Its ranking (CLÁSICO's totals), by the difficulty picked in its tabs
  const [classicRankDifficulty, setClassicRankDifficulty] = useState<Difficulty | null>(null);

  const rankingPanel = (
    <>
      {/* Daily challenge still loading: same box (title, empty rows) */}
      <TopScores
        // (a new one for CLÁSICO's tab: its own tabs and cache)
        key={classicTab ? "classic-tab" : "mode"}
        mode={
          classicTab
            ? "infinite"
            : gameMode === "babel" || gameMode === "arcade" || gameMode === "sprint"
              ? gameMode
              : "infinite"
        }
        difficultyTabs={classicTab ? setClassicRankDifficulty : undefined}
        // Creating a room: the ranking of the language picked for it
        language={!classicTab && startMode === "multi" ? newRoomLanguage : undefined}
        difficulty={
          classicTab
            ? (classicRankDifficulty ??
              (gameDifficulty === "daily" ? "easy" : gameDifficulty))
            : rankingDifficulty
        }
        challengeNumber={
          rankingDifficulty === "daily"
            ? dailyChallenge?.challenge_number
            : undefined
        }
        dailyDifficulty={dailyChallenge?.difficulty}
        loading={rankingDifficulty === "daily" && !dailyChallenge}
      />
      {/* (the daily challenge has a single ranking: nothing to follow) */}
      {!classicTab && rankingDifficulty !== "daily" && (
        <small className="top-scores__note">{t("topScores.followsMode")}</small>
      )}
    </>
  );


  // What can't be played without a connection
  const needsConnection =
    !online &&
    !classicTab &&
    !savedHere &&
    (joinMode ||
      players === "multi" ||
      ROOM_ONLY.includes(gameMode) ||
      (isDailyChallengeSelected && !dailyChallenge));

  const fiestaTwoSteps =
    isMobileUa && ROOM_ONLY.includes(gameMode) && !joinMode;
  // FIESTA's menu: crear / unirse as tabs
  const fiestaTabs = ROOM_ONLY.includes(gameMode);
  const fiestaFirst = fiestaTwoSteps && fiestaStep === 1;
  // Back on the mode picker (or another mode): the first step again
  useEffect(() => {
    setFiestaStep(1);
  }, [gameMode, homeStep]);

  const playClassic = () => {
    setClassicOpen(false);
    sfx("modeClassic");
    setGameMode("infinite");
  };
  // The start button's colour: the mode's, or (INFINITO) the difficulty's
  const startColor = (difficulty: Difficulty) =>
    isDailyChallengeSelected
      ? "btn--daily"
      : gameMode === "babel"
        ? "btn--babel"
        : gameMode === "infinite"
          ? "btn--classic"
          : gameMode === "fiesta"
            ? "btn--lose"
            : gameMode === "sprint"
            ? "btn--sprint"
            : difficulty === "kids"
              ? "btn--kids"
              : difficulty === "easy"
                ? "btn--win"
                : difficulty === "hard"
                  ? "btn--lose"
                  : "";
  const startButton = classicTab ? (
    <button className="btn btn--classic" onClick={playClassic}>
      {t("arcade.classicPlay")}
    </button>
  ) : needsConnection ? (
    // No connection: rooms, FIESTA and a daily challenge not loaded can't
    // start (the button says why)
    <button className="btn" disabled title={t("offline.roomsNeedConnection")}>
      {t("offline.needsConnection")}
    </button>
  ) : fiestaFirst ? (
    <button className="btn btn--lose" onClick={() => setFiestaStep(2)}>
      {t("fiesta.home.next")}
    </button>
  ) : savedHere ? (
    // A game of this mode saved: drop it (asked how first) or go on with it,
    // half the row, CONTINUAR on the right, the colour of a new game's
    // button
    <>
      <button className="btn btn--lose" onClick={() => setSavedEndOpen(true)}>
        {t("savedGame.end")}
      </button>
      <button
        // (the mode's colour: INFINITO yellow, whatever its difficulty)
        className={`btn ${savedHere.gameMode === "arcade" ? "" : startColor(savedHere.gameDifficulty)}`}
        disabled={resumeBusy}
        onClick={() => void resumeSaved(savedHere.gameMode)}
      >
        {t("savedGame.resumeGame")}
      </button>
    </>
  ) : joinMode ? (
    // (FIESTA's colour, like "crear sala")
    <button
      className="btn btn--lose"
      onClick={() => void joinWithCode(joinCode)}
      disabled={joining}
    >
      {t("game.joinRoom")}
    </button>
  ) : (
    <button
      className={`btn ${startColor(gameDifficulty)}`}
      onClick={() =>
        // (FIESTA from a phone: a word first, see FiestaPhoneHostModal)
        isMobileUa && ROOM_ONLY.includes(gameMode) && !hostPlays
          ? setPhoneHostWarn(true)
          : void handleSubmit()
      }
    >
      {getButtonText()}
    </button>
  );

  // A room's screen, picked like the language: the title on top, two
  // options (a main one, or everyone on their phone, whoever creates it too)
  const screenPicker = (
    <div
      className="room-lang-picker screen-picker"
      role="radiogroup"
      aria-label={t("gameStart.screenLabel")}
    >
      <span className="room-lang-picker__label">
        {t("gameStart.screenLabel")}
      </span>
      <div className="room-lang-picker__options">
        {([false, true] as const).map((plays) => (
          <button
            key={String(plays)}
            type="button"
            role="radio"
            aria-checked={hostPlays === plays}
            className={`room-lang-picker__option ${hostPlays === plays ? "is-active" : ""}`}
            onClick={() => setHostPlays(plays)}
          >
            {t(plays ? "gameStart.screenEach" : "gameStart.screenMain")}
          </button>
        ))}
      </div>
    </div>
  );

  // "Mi usuario" (desktop: the header button; phones: YO): in the box, like the
  // mode picker (wide, no ranking)
  const userOpen = useGameStore((s) => s.userOpen) && hasValidName;
  // Leaving the home (a game, a room): back to the modes next time
  useEffect(() => () => useGameStore.getState().setUserOpen(false), []);
  // "Mi usuario" › the game history: its own screen, the whole box (an
  // account's; closing "Mi usuario" closes it)
  const historyOpen =
    useUserSubview((s) => s.history) &&
    userOpen &&
    authStatus === "account";
  useEffect(() => {
    if (!userOpen) useUserSubview.getState().setHistory(false);
  }, [userOpen]);
  const historyHeight = useUserSubview((s) => s.historyHeight);
  const editingProfile = useUserSubview((s) => s.editing);
  const onModes = homeStep === "modes" || userOpen;
  // The page's illustration: the home's own, or the open menu's mode
  useLayoutEffect(() => {
    usePageScene.setState({ menu: onModes ? null : gameMode });
    return () => usePageScene.setState({ menu: null });
  }, [onModes, gameMode]);
  // Desktop "Mi usuario": two boxes like a mode's menu and its ranking (the
  // notices on the right)
  const userSplit = userOpen && !isMobileUa && !historyOpen;
  // Desktop, the first visit: two boxes too, the name on the left and,
  // on the right, what can be played (the modes, one after another)
  // The first visit's home (the name, or ENTRAR)
  const welcomeHome = welcome && homeStep === "modes" && !userOpen;
  const welcomeSplit =
    welcome && !userOpen && homeStep === "modes" && !isMobileUa;
  // The home's own screens with a player (phones: the bottom menu's)
  const homeMain = homeStep === "modes" && !userOpen && !welcome;
  const navTab: HomeTab = userOpen ? "user" : homeTab;
  const selectTab = (tab: HomeTab) => {
    if (tab === "user") {
      if (userOpen) {
        setUserKey((k) => k + 1);
        useUserSubview.getState().setHistory(false);
      }
      useGameStore.getState().setUserOpen(true);
    } else {
      setHomeTab(tab);
      useGameStore.getState().setUserOpen(false);
    }
    if (homeStep !== "modes") backToModes();
    setCodeError(false);
    setJoinError(null);
    window.scrollTo(0, 0);
  };
  // Each view of the home comes in like the BABEL screens: from the right
  // going in (a mode, joining, "Mi usuario", the ranking), from the left
  // coming back; the mode's badge pops
  // (FIESTA's crear / unirse are tabs of its menu: switching them is not
  // a new screen, nothing slides in)
  const homeView = historyOpen
    ? "history"
    : userOpen
    ? "user"
    : homeStep === "modes"
      ? isMobileUa && !welcome
        ? `tab-${homeTab}`
        : "modes"
              : // (FIESTA on phones, second step: one more screen, its boxes
          // slide in like a mode's menu)
          fiestaStep === 2 &&
            isMobileUa &&
            ROOM_ONLY.includes(gameMode) &&
            !joinMode
          ? "fiesta-step2"
          : `menu-${gameMode}`;
  const homeDepth =
    {
      modes: 0,
      // Phones: the bottom menu's order, side by side
      "tab-play": 0,
      "tab-rooms": 0.1,
      "tab-ranking": 0.2,
      user: isMobileUa ? 0.3 : 1,
      history: 1.5,
      "fiesta-step2": 1.5,
    }[homeView] ?? 1;
  const homeRef = useSlideIn<HTMLDivElement>(homeView, homeDepth, {
    items:
      ".home__container > :not(.mode-picker, .home-welcome, .rooms-home, .ranking-home), .mode-picker__title, .mode-picker .home-mode-row, .home-mode, .rooms-home > *, .ranking-home > *, .home-welcome > *, .ranking--lg, .fiesta-settings > *",
    pop: ".mode-head__badge, .mode-top__name",
  });
  // (the home's own screens: the game, not the last mode)
  const howToMode = homeStep === "modes" || userOpen ? "lexio" : gameMode;
  // "Cómo se juega" offers itself (its cover asks first, a beat after the
  // screen shows): each mode the first time its menu is entered; LEXIO (the
  // game in general) the first time on the mode picker, once there's a
  // player and no window open, never to whoever came in through a room's
  // link or QR. Until it's seen or put off, its button stands out
  const [howtoTick, setHowtoTick] = useState(0);
  const [howtoIntro, setHowtoIntro] = useState(false);
  const nameModalOpen = useGameStore((s) => s.nameModalOpen);
  useEffect(() => {
    if (!hasValidName || welcome || userOpen || nameModalOpen || joinMode)
      return;
    if (!isHowtoMode(howToMode)) return;
    if (
      howToMode === "lexio"
        ? homeStep !== "modes" || cameByLink()
        : homeStep !== "menu"
    )
      return;
    if (!shouldOfferHowto(howToMode) || howtoAutoShown.has(howToMode)) return;
    const id = window.setTimeout(() => {
      howtoAutoShown.add(howToMode);
      setHowtoIntro(true);
      setHowToPlayModal(true);
    }, 600);
    return () => window.clearTimeout(id);
  }, [
    howToMode,
    homeStep,
    hasValidName,
    welcome,
    userOpen,
    nameModalOpen,
    joinMode,
  ]);
  void howtoTick;
  const howToHighlight = isHowtoMode(howToMode) && highlightHowto(howToMode);
  const howToButton = (
    <button
      type="button"
      className={`btn btn--sm btn--ghost ${howToHighlight ? "howto-btn--new" : ""}`}
      onClick={() => {
        setHowtoIntro(false);
        setHowToPlayModal(true);
      }}
    >
      {t(`gameStart.howToPlayIn.${howToMode}`)}
    </button>
  );
  // Phones, INFINITO's menu: CLÁSICO (the old infinite, after a notice);
  // desktop: a tab of its own instead (see classicTab)
  // (in SOLO: the room tab is the fullest, and CLÁSICO's menu has its own)
  const classicButton = homeStep === "menu" &&
    gameMode === "arcade" &&
    isMobileUa && (
      <div className="h-section gap-xs f-jc-c secondary-actions">
        <button
          type="button"
          className="btn btn--sm btn--ghost classic-btn"
          onClick={() => setClassicOpen(true)}
        >
          {t("arcade.classic")}
        </button>
      </div>
    );
  // A mode's menu: beside its name, short (which mode, for screen readers)
  const modeHowToButton = (
    <button
      type="button"
      className={`btn btn--sm mode-top__how ${howToHighlight ? "howto-btn--new" : ""}`}
      aria-label={t(`gameStart.howToPlayIn.${howToMode}`)}
      onClick={() => {
        setHowtoIntro(false);
        setHowToPlayModal(true);
      }}
    >
      {t("gameStart.howToPlayButton")}
    </button>
  );
  // What the mode is (SPRINT's room: what the picked way of playing it means)
  const explain = [
    t(`home.explain.${gameMode}`),
    ...(gameMode === "sprint"
      ? SPRINT_KINDS.map((k) => (
          <Fragment key={k}>
            <b>{t(`sprint.kinds.${k}`)}:</b> {t(`sprint.kindDesc.${k}`)}
          </Fragment>
        ))
      : []),
  ];
  // The room's code, on the home and in FIESTA's menu
  const codeProblem = codeError ? t("gameStart.invalidCode") : joinError;
  const codeField = (id?: string, tiles = false) => (
    <RoomCodeField
      id={id}
      tiles={tiles}
      value={joinCode}
      disabled={!online && !joinMode}
      onChange={(code) => {
        setCodeError(false);
        setJoinError(null);
        setJoinCode(code);
      }}
      onEnter={() => void joinWithCode(joinCode)}
      onScan={canScanQr ? () => setScannerOpen(true) : undefined}
    />
  );
  // Desktop: joining a room, the grid's last box (not a mode: no colour of its own)
  const joinTile = (
    <div className="home-mode home-join">
      {/* (a click anywhere on it: to write) */}
      <label htmlFor="home-room-code" className="home-join__body">
        <span className="home-join__title">{t("home.rooms.joinTitle")}</span>
        {codeField("home-room-code", true)}
        <span className={`home-join__hint ${codeProblem ? "is-error" : ""}`} role="status">
          {codeProblem ?? t(online ? "home.rooms.typeCode" : "offline.roomsNeedConnection")}
        </span>
      </label>
      {/* The room it was in, still open (the host's window can also close it) */}
      {openRoom && online && (
        <button
          type="button"
          className="btn home-join__back"
          disabled={joining}
          onClick={() =>
            openRoom.role === "host"
              ? useRejoinStore.getState().ask()
              : void backToRoom(openRoom)
          }
        >
          {t("rejoin.backTo", { code: openRoom.code })}
        </button>
      )}
      <button
        type="button"
        className="btn home-join__go"
        disabled={!online || joining}
        // (the code not whole yet: to write it)
        onClick={() =>
          joinCode.length < ROOM_CODE_LENGTH
            ? document.getElementById("home-room-code")?.focus()
            : void joinWithCode(joinCode)
        }
      >
        {t("home.rooms.enter")}
      </button>
    </div>
  );
  const installButton = showInstall && (
    <button
      type="button"
      className="btn btn--sm btn--ghost"
      onClick={() => setInstallOpen(true)}
    >
      {t("install.button")}
    </button>
  );

  return (
    <>
      <div className="game__container game__container--home f-jc-c pos-rel">
        <div
          className="h-section gap-lg"
          ref={homeRef}
          style={
            historyOpen && historyHeight && !isMobileUa
              ? ({ "--history-h": `${historyHeight}px` } as React.CSSProperties)
              : undefined
          }
        >
          <div
            className={`home__container ${onModes && !userSplit && !welcomeSplit ? "home__container--modes" : ""} ${welcomeSplit ? "home__container--welcome" : ""} ${
              userOpen ? "home__container--user" : ""
            } ${historyOpen ? "home__container--history" : ""}`}
          >
            {historyOpen ? (
              <Suspense fallback={null}>
                <HistoryScreen />
              </Suspense>
            ) : userOpen ? (
              <Suspense fallback={null}>
                <UserSection
                  key={userKey}
                  split={userSplit}
                  actions={
                    isMobileUa && (
                      <>
                        {howToButton}
                        {installButton}
                        <button
                          type="button"
                          className="btn btn--sm btn--ghost user-menu__missing"
                          onClick={() => setFeedbackOpen(true)}
                        >
                          {t("wordFeedback.missing")}
                        </button>
                      </>
                    )
                  }
                />
              </Suspense>
            ) : homeStep === "modes" ? (
              <>
                {clanRoom && homeTab === "play" && (
                  <p className="clan-room-hint">
                    {t("clans.pickModeFor", { name: clanRoom })}
                  </p>
                )}
                {welcome ? (
                  <HomeWelcome />
                ) : isMobileUa && homeTab === "rooms" ? (
                  <RoomsHome
                    field={codeField()}
                    error={codeProblem}
                    joining={joining}
                    onJoin={() => void joinWithCode(joinCode)}
                    onBack={(room) => void backToRoom(room)}
                    onCreate={createRoomOf}
                  />
                ) : isMobileUa && homeTab === "ranking" ? (
                  <RankingHome
                    challengeNumber={dailyChallenge?.challenge_number}
                    dailyDifficulty={dailyChallenge?.difficulty}
                    dailyPlayed={alreadyPlayed}
                  />
                ) : (
                  <ModePicker
                    onPick={pickMode}
                    onResume={(m) => void resumeSaved(m)}
                    onChooseSaved={() => setSavedPickOpen(true)}
                    resuming={resumeBusy}
                    dailyPlayed={playedCheck ?? undefined}
                    dailyReady={!!dailyChallenge}
                    lastTile={homeMain && joinTile}
                  />
                )}
              </>
            ) : (
              <>
                <ModeHeader
                  mode={gameMode}
                  at={savedOfMode ? savedWhere(savedOfMode).value : undefined}
                  done={isDailyChallengeSelected && !!alreadyPlayed}
                  // (phones, CLÁSICO: its ranking needs the room)
                  flat={isMobileUa && gameMode === "infinite"}
                  explain={fiestaTwoSteps && fiestaStep === 2 ? undefined : explain}
                  shown={sprintRoom ? 1 + SPRINT_KINDS.indexOf(sprintKind) : 0}
                  howTo={fiestaTwoSteps && fiestaStep === 2 ? undefined : modeHowToButton}
                  onBack={
                    fiestaTwoSteps && fiestaStep === 2
                      ? () => setFiestaStep(1)
                      : backToModes
                  }
                />
                {/* Alone or a room (modes with rooms; joining is on the home) */}
                {/* FIESTA (rooms only): crear / unirse, like the other
                      modes' tabs (first step only on phones) */}
                {fiestaTabs && !(fiestaTwoSteps && fiestaStep === 2) && (
                  <PlayersSelector
                    mode={startMode}
                    onModeChange={handleModeChange}
                    onDifficultyChange={handleDifficultyChange}
                    enableSingle={false}
                  />
                )}
                {!joinMode &&
                  !ROOM_ONLY.includes(gameMode) &&
                  ROOM_MODES.includes(gameMode) && (
                    <PlayersSelector
                      mode={startMode}
                      onModeChange={(m) => {
                        setClassicTabOn(false);
                        setClassicRankingOn(false);
                        handleModeChange(m);
                      }}
                      onDifficultyChange={handleDifficultyChange}
                      enableJoin={false}
                      ranking={
                        isMobileUa && gameMode === "infinite"
                          ? {
                              active: classicRanking,
                              onSelect: () => setClassicRankingOn(true),
                            }
                          : undefined
                      }
                      classic={
                        !isMobileUa && gameMode === "arcade"
                          ? {
                              active: classicTab,
                              onSelect: () => {
                                sfx("modeClassic");
                                setClassicTabOn(true);
                              },
                              symbol: MODE_SYMBOL.infinite,
                            }
                          : undefined
                      }
                    />
                  )}
                {classicRanking && (
                  <div className="ranking-home ranking-home--in-mode">
                    <div className="score__container--box dark w100 mobile-ranking">
                      <RankingDifficulties
                        active={classicRankDifficulty ?? gameDifficulty}
                        onChange={setClassicRankDifficulty}
                      />
                      <TopScores
                        mode="infinite"
                        difficulty={classicRankDifficulty ?? gameDifficulty}
                      />
                    </div>
                  </div>
                )}
                {/* Each mode's options, stacked in the same space: the box keeps
              the tallest one's height, so it doesn't jump when switching */}
                <div
                  hidden={classicRanking}
                  className={`mode-panels ${
                    ROOM_MODES.includes(gameMode)
                      ? ""
                      : "mode-panels--single"
                  }`}
                >
                  <div
                    className={`mode-panel ${panelMode === "single" ? "is-active" : ""}`}
                    aria-hidden={panelMode !== "single"}
                  >
                    {savedHere ? (
                      <SavedGamePanel saved={savedHere} />
                    ) : isDailyChallengeSelected ? (
                      <DailyChallengeInfo challenge={dailyChallenge} result={dailyResult} />
                    ) : (
                      <DifficultySelector
                        gameDifficulty={gameDifficulty}
                        onDifficultyChange={handleDifficultyChange}
                      />
                    )}
                    {/* The words' language (the same as in "MI USUARIO") */}
                    {/* Who it's saved as (accounts with clans), beside it */}
                    {!savedHere && (
                      <PlayAsPicker
                        aside={soloLanguagePicker(false)}
                        alone={soloLanguagePicker(true)}
                      />
                    )}
                    {classicButton}
                  </div>
                  <div
                    className={`mode-panel ${panelMode === "multi" ? "is-active" : ""}`}
                    aria-hidden={panelMode !== "multi"}
                  >
                    {/* (FIESTA has no difficulty to choose) */}
                    {!ROOM_ONLY.includes(gameMode) && (
                      <DifficultySelector
                        gameDifficulty={gameDifficulty}
                        onDifficultyChange={handleDifficultyChange}
                      />
                    )}
                    {/* Shared main screen, or everyone (host included) plays
                  on their own phone */}
                    {ROOM_ONLY.includes(gameMode) ? (
                      fiestaTwoSteps && fiestaStep === 2 ? (
                        // Phones: the party's options (desktop: in the
                        // ranking's place)
                        <FiestaOptions className="fiesta-settings--stack" />
                      ) : (
                        <>
                          <FiestaGroupField />
                          <div className="room-create-line">
                            {screenPicker}
                            {roomLanguagePicker}
                          </div>
                          {/* (desktop: no room for it, the box mustn't grow;
                              the list's own line says it) */}
                          {isMobileUa && (
                            <p className="mode-room-note">
                              {t(hostPlays ? "fiesta.home.noScreen" : "fiesta.home.withScreen")}
                            </p>
                          )}
                        </>
                      )
                    ) : (
                      <>
                      {gameMode === "sprint" && !isMobileUa && <SprintKindPicker note={false} />}
                      <div className="room-create-line">
                      {gameMode === "sprint" && isMobileUa && <SprintKindPicker row />}
                      {screenPicker}
                      {roomLanguagePicker}
                      </div>
                      </>
                    )}
                  </div>
                  {/* Desktop, INFINITO: CLÁSICO's tab, what it is */}
                  {gameMode === "arcade" && !isMobileUa && (
                    <div
                      className={`mode-panel ${panelMode === "classic" ? "is-active" : ""}`}
                      aria-hidden={panelMode !== "classic"}
                    >
                      <ClassicModeInfo />
                    </div>
                  )}
                  {/* Joining: the room already has its difficulty */}
                  <div
                    className={`mode-panel ${panelMode === "join" ? "is-active" : ""}`}
                    aria-hidden={panelMode !== "join"}
                  >
                    <div className="v-section gap-xs">
                      {codeField()}
                      <small
                        className={`txt-center lost ${codeProblem ? "" : "op-0"}`}
                      >
                        {codeProblem || "\u00a0"}
                      </small>
                    </div>
                  </div>
                </div>
              </>
            )}
            {!isMobileUa && !onModes && (
              <div className={`start-actions ${savedHere ? "start-actions--stack" : ""}`}>{startButton}</div>
            )}
          </div>
          {welcomeSplit && (
            <div className="ranking ranking--lg v-section gap-md top-scores">
              <div className="score__container--box dark">
                <WelcomeModes />
              </div>
            </div>
          )}
          {userSplit && (
            <div className="home__container home__container--notices">
              <Suspense fallback={null}>
                <UserNoticesBox />
              </Suspense>
            </div>
          )}
          {/* FIESTA has no ranking: its options take that place */}
          {/* (joining one: how it's played from your device) */}
          {!isMobileUa && !onModes && fiestaTabs && joinMode && (
            <div className="ranking ranking--lg v-section gap-md top-scores fiesta-home-options">
              <div className="score__container--box dark">
                <FiestaJoinHelp />
              </div>
            </div>
          )}
          {!isMobileUa &&
            !onModes &&
            ROOM_ONLY.includes(gameMode) &&
            !joinMode && (
              <div className="ranking ranking--lg v-section gap-md top-scores fiesta-home-options">
                <div className="score__container--box dark">
                  <h3 className="screen-ribbon screen-ribbon--pink fiesta-home-options__title">
                    {t("fiesta.room.settingsTitle")}
                  </h3>
                  <FiestaOptions className="fiesta-settings--stack" />
                </div>
              </div>
            )}
          {!isMobileUa && !onModes && !ROOM_ONLY.includes(gameMode) && (
            <div className="ranking ranking--lg v-section gap-md top-scores">
              <div className="score__container--box dark">{rankingPanel}</div>
            </div>
          )}
        </div>
        {/* The first visit: the language and how to play, nothing else */}
        {welcomeHome ? (
          <>
            <WelcomeLanguage />
            <div className="panel-actions">
              <button
                type="button"
                className="btn btn--sta btn--xs"
                onClick={() => {
                  setHowtoIntro(false);
                  setHowToPlayModal(true);
                }}
              >
                {t("welcome.howTo")}
              </button>
            </div>
          </>
        ) : (
          <>
            {/* Phones: the player is in the bottom menu (YO) */}
            {!isMobileUa && <UserBadge />}
            {/* Top-right corner, next to the sound button: "¿Falta algo?", or
                "cómo jugar" on the home (phones: YO too, so it stays put) */}
            <div className="panel-actions">
              {homeMain || (isMobileUa && onModes) ? (
                <button
                  type="button"
                  className={`btn home-howto ${howToHighlight ? "howto-btn--new" : ""}`}
                  onClick={() => {
                    setHowtoIntro(false);
                    setHowToPlayModal(true);
                  }}
                >
                  {t("gameStart.howToPlayButton")}
                </button>
              ) : (
                <HelpButton onClick={() => setFeedbackOpen(true)} />
              )}
              <FullscreenButton />
              <GameSound />
            </div>
          </>
        )}
      </div>
      {/* Mobile: outside the panel, stuck to the bottom of the screen */}
      {/* (not on CLÁSICO's ranking: nothing to start there, and it fits) */}
      {isMobileUa && !onModes && !classicRanking && (
        <div className={`screen-actions ${welcome ? "" : "screen-actions--over-nav"}`}>{startButton}</div>
      )}
      {/* Phones: the app's menu, until a game starts (under the screen's own
          button, when it has one). Not while editing the profile: a tap on
          it would lose what's not saved */}
      {isMobileUa && !welcome && !editingProfile && (
        <HomeNav active={navTab} soft={!onModes} onSelect={selectTab} />
      )}
      {!welcome && <RejoinModal busy={joining} onBack={(room) => void backToRoom(room)} />}
      <SavedPickModal
        open={savedPickOpen}
        busy={resumeBusy}
        onPick={(m) => void resumeSaved(m).then(() => setSavedPickOpen(false))}
        onClose={() => setSavedPickOpen(false)}
      />
      <InstallModal isOpen={installOpen} setOpen={setInstallOpen} />
      <SavedGameEndModal
        mode={savedHere?.gameMode ?? null}
        open={savedEndOpen}
        onClose={() => setSavedEndOpen(false)}
      />
      <FiestaPhoneHostModal
        open={phoneHostWarn}
        onClose={() => setPhoneHostWarn(false)}
        onCreate={() => {
          setPhoneHostWarn(false);
          void handleSubmit();
        }}
        onPhones={() => {
          setPhoneHostWarn(false);
          setHostPlays(true);
          void handleSubmit();
        }}
        onJoin={() => {
          setPhoneHostWarn(false);
          setFiestaStep(1);
          handleModeChange("join");
        }}
      />
      <GroupNameModal
        open={groupModalOpen}
        initial={groupName}
        onClose={() => setGroupModalOpen(false)}
        onConfirm={(name) => {
          setGroupName(name);
          setGroupModalOpen(false);
          void handleSubmit({ groupName: name });
        }}
      />
      <WordFeedbackModal
        isOpen={feedbackOpen}
        setModalOpen={setFeedbackOpen}
        lastLevelWords={[]}
        difficulty={gameDifficulty}
        roomName={playerName}
      />
      <ClassicModeModal
        isOpen={classicOpen}
        onClose={() => setClassicOpen(false)}
        onPlay={playClassic}
      />
      <QrScannerModal
        isOpen={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onCode={handleScannedCode}
      />
      {/* Loaded the first time it opens */}
      {howToEverOpen && isHowtoMode(howToMode) && (
        <Suspense fallback={null}>
          <ModeOnboarding
            // (one window at a time: first, the room to go back to)
            isOpen={howToPlayModal && !askingRoom}
            onClose={() => {
              setHowToPlayModal(false);
              setHowtoTick((n) => n + 1);
            }}
            intro={howtoIntro}
            mode={howToMode as HowtoMode}
          />
        </Suspense>
      )}
    </>
  );
}
