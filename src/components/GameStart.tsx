import { Suspense, useState, useEffect, useCallback, useRef } from "react";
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
import UserTile from "../atoms/UserTile";

import useRandomWords from "../hooks/useRandomWords";
import useSetMechanics from "../hooks/useSetMechanics";
import useDailyChallenge from "../hooks/useDailyChallenge";
import useRoomManager from "../hooks/useRoomManager";
import useMobileLayout from "../hooks/useMobileLayout";

import useGameStore from "../store/useGameStore";
import { resetArcadeRun } from "../store/useArcadeStore";
import useAuthStore from "../store/useAuthStore";
import SegmentedTabs from "../atoms/SegmentedTabs";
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
import ModePicker, { MODE_SYMBOL, ModeHeader } from "../atoms/ModePicker";
import ClassicModeModal, { ClassicModeInfo } from "../atoms/ClassicModeModal";
import useSlideIn from "../hooks/useSlideIn";
import GroupNameModal from "../atoms/GroupNameModal";
import PlayAsPicker from "../atoms/PlayAsPicker";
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
};

/** The difficulty's tap: higher the harder */
const DIFFICULTY_RATE: Partial<Record<Difficulty, number>> = {
  kids: 0.9,
  easy: 1,
  medium: 1.12,
  hard: 1.26,
};

/** Modes that can be played in a room */
const ROOM_MODES: GameModeId[] = ["arcade", "infinite", "babel", "fiesta"];
/** Only in a room, and always with a main screen (FIESTA) */
const ROOM_ONLY: GameModeId[] = ["fiesta"];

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
  } = useGameStore();
  const [howToPlayModal, setHowToPlayModal] = useState(false);
  const [howToEverOpen, setHowToEverOpen] = useState(false);
  useEffect(() => {
    if (howToPlayModal) setHowToEverOpen(true);
  }, [howToPlayModal]);
  // Mobile: ranking is a tab of the screen instead of a modal
  // "Unirse": join an existing room with its code (or its QR, in the app)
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

  // Phones, in a mode's menu: "jugar" and its ranking as two tabs
  const [menuTab, setMenuTab] = useState<"play" | "ranking">("play");
  // FIESTA on phones: two steps (difficulty and group, then the party's
  // options and "crear sala")
  const [fiestaStep, setFiestaStep] = useState<1 | 2>(1);
  // FIESTA on phones: "this phone will be the main screen" before creating
  const [phoneHostWarn, setPhoneHostWarn] = useState(false);
  // Home in two steps: first the mode, then its menu
  const [homeStep, setHomeStep] = useState<"modes" | "menu">(() =>
    modePickedThisSession || players === "multi" ? "menu" : "modes",
  );
  // Mobile ranking tab: its own difficulty (doesn't change the game's).
  // null = follow the difficulty selected to play.
  const [rankingTabDifficulty, setRankingTabDifficulty] =
    useState<Difficulty | null>(null);
  // The daily challenge is a mode (remembered, like the difficulty)
  const isDailyChallengeSelected = gameMode === "daily";
  const isMobileUa = useMobileLayout();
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
    alreadyPlayed,
    playedCheck,
    loadDailyChallenge,
    startDailyChallenge,
  } = useDailyChallenge();

  useEffect(() => {
    if (isDailyChallengeSelected && !dailyChallenge && !loadingChallenge) {
      loadDailyChallenge();
    }
  }, [
    isDailyChallengeSelected,
    dailyChallenge,
    loadingChallenge,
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
      if (hostPlays && (!opts?.groupName || !isValidPlayerName(group))) {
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
        hostPlays
          ? group
          : ROOM_ONLY.includes(gameMode) && isValidPlayerName(groupName)
            ? groupName
            : undefined,
        ROOM_MODES.includes(gameMode) ? gameMode : "infinite",
      );

      if (result.error || !result.data) setRoomLanguage(null);
      if (!result.error && result.data) {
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

  const handleScannedCode = useCallback(
    (code: string) => {
      setScannerOpen(false);
      setJoinCode(code);
      void joinWithCode(code);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [playerName],
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      if (joinMode) void joinWithCode(joinCode);
      else handleSubmit();
    }
  };

  const getButtonText = () => {
    if (isDailyChallengeSelected) {
      return t("gameStart.startDaily");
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
    setMenuTab("play");
    setRankingTabDifficulty(null);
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
      handleGameModeChange(next);
      handleModeChange("multi");
      setHostPlays(true);
      openMenu();
      return;
    }
    setClanRoom(null);
    // Room-only modes (FIESTA): straight to the room's options, main screen
    // (phones: usually to join one, so that tab first; the main screen is
    // a computer or a TV)
    if (ROOM_ONLY.includes(next)) {
      setJoinFromModes(false);
      handleModeChange(isMobileUa ? "join" : "multi");
      handleGameModeChange(next);
      setHostPlays(false);
      openMenu();
      return;
    }
    handleModeChange("single");
    // INFINITO's tile with only a CLÁSICO game saved: straight to CLÁSICO
    // (its tile says ¿CONTINUAR? for it too)
    handleGameModeChange(
      next === "arcade" && !getSavedGame("arcade") && getSavedGame("infinite") ? "infinite" : next,
    );
    openMenu();
  };
  // Joining from the mode picker: "atrás" goes back there (from a mode's
  // menu: back to that menu)
  const [joinFromModes, setJoinFromModes] = useState(false);
  const pickJoin = () => {
    setJoinFromModes(true);
    handleModeChange("join");
    openMenu();
  };
  const backToModes = () => {
    handleModeChange("single");
    setHomeStep("modes");
  };

  const rankingDifficulty: Difficulty = isDailyChallengeSelected
    ? "daily"
    : gameDifficulty;

  // Ranking shown: on mobile the one picked in its tabs (doesn't change the
  // game's difficulty); otherwise / until then, the difficulty selected to play
  const shownRankingDifficulty =
    (isMobileUa && rankingTabDifficulty) || rankingDifficulty;

  const handleRankingDifficulty = (difficulty: Difficulty) => {
    setRankingTabDifficulty(difficulty);
    // The daily ranking needs today's challenge number
    if (difficulty === "daily" && !dailyChallenge && !loadingChallenge) {
      void loadDailyChallenge();
    }
  };

  const retryNote = alreadyPlayed && shownRankingDifficulty === "daily" && (
    <p className="daily-retry-note">{t("dailyChallenge.retryNote")}</p>
  );

  // Desktop, INFINITO's menu: the CLÁSICO tab (what it is, and the way to it)
  const [classicTabOn, setClassicTabOn] = useState(false);
  const classicTab = classicTabOn && !isMobileUa && gameMode === "arcade" && !joinMode;
  // SOLO in a mode with a game saved: that game instead of a new one
  const savedHere = useSavedGame(
    players === "single" && !joinMode && !classicTab && isPausableMode(gameMode) ? gameMode : null,
  );
  useEffect(() => {
    setClassicTabOn(false);
  }, [gameMode, homeStep]);
  const panelMode: StartMode | "classic" = classicTab ? "classic" : startMode;
  // Its ranking (CLÁSICO's totals), by the difficulty picked in its tabs
  const [classicRankDifficulty, setClassicRankDifficulty] = useState<Difficulty | null>(null);

  const rankingPanel = (
    <>
      {/* Mobile only: on desktop the ranking follows the selected difficulty
          (the daily challenge is a mode of its own, with a single ranking) */}
      {isMobileUa && !isDailyChallengeSelected && (
        <SegmentedTabs
          tabs={(["kids", "easy", "medium", "hard"] as Difficulty[]).map((d) => ({
            key: d,
            label: t(`difficulties.${d}`),
            // Same colors as the difficulty buttons
            className: `segmented-tabs__tab--${d}`,
          }))}
          active={shownRankingDifficulty}
          onChange={handleRankingDifficulty}
          size="sm"
        />
      )}
      {/* Desktop: the note on top; phones: under the box (same box size
          for every ranking) */}
      {!isMobileUa && retryNote}
      {/* Daily challenge still loading: same box (title, empty rows) */}
      <TopScores
        // (a new one for CLÁSICO's tab: its own tabs and cache)
        key={classicTab ? "classic-tab" : "mode"}
        periodTabs
        mode={
          classicTab
            ? "infinite"
            : gameMode === "babel" || gameMode === "arcade"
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
            : shownRankingDifficulty
        }
        challengeNumber={
          shownRankingDifficulty === "daily"
            ? dailyChallenge?.challenge_number
            : undefined
        }
        loading={shownRankingDifficulty === "daily" && !dailyChallenge}
      />
      {/* (the daily challenge has a single ranking: nothing to follow) */}
      {!isMobileUa && !classicTab && shownRankingDifficulty !== "daily" && (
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
  // FIESTA's menu (not the generic "unirse" of the mode picker)
  const fiestaTabs = ROOM_ONLY.includes(gameMode) && !joinFromModes;
  const fiestaFirst = fiestaTwoSteps && fiestaStep === 1;
  // Back on the mode picker (or another mode): the first step again
  useEffect(() => {
    setFiestaStep(1);
  }, [gameMode, homeStep]);
  // No daily challenge in English (its word is Spanish): back to the modes
  useEffect(() => {
    if (playLanguage === "en" && gameMode === "daily" && homeStep === "menu")
      setHomeStep("modes");
  }, [playLanguage, gameMode, homeStep]);

  const playClassic = () => {
    setClassicOpen(false);
    sfx("modeClassic");
    setGameMode("infinite");
    setMenuTab("play");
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
    // each the whole width, CONTINUAR at the bottom (where the main button
    // always is), the colour of a new game's button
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
    // (in FIESTA's menu: its colour, like "crear sala")
    <button
      className={`btn ${fiestaTabs ? "btn--lose" : ""}`}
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
        isMobileUa && ROOM_ONLY.includes(gameMode)
          ? setPhoneHostWarn(true)
          : void handleSubmit()
      }
    >
      {getButtonText()}
    </button>
  );

  // Phones: a mode's ranking tab (joining has no ranking)
  const rankingTab =
    isMobileUa && homeStep === "menu" && !joinMode && menuTab === "ranking";
  // Joining a room: in the modes step and in the menus of modes with rooms
  const joinButton = !joinMode &&
    !(welcome && homeStep === "modes") &&
    !(homeStep !== "modes" && fiestaTabs) &&
    (homeStep === "modes" || gameMode !== "daily") && (
      <button
        type="button"
        className="btn btn--sm btn--ghost home-join"
        disabled={!online}
        title={online ? undefined : t("offline.roomsNeedConnection")}
        onClick={() => {
          if (homeStep === "modes") pickJoin();
          else {
            setJoinFromModes(false);
            handleModeChange("join");
          }
        }}
      >
        {t("home.joinRoom")}
      </button>
    );
  // "Mi usuario" (the header button or its tile): in the box, like the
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
  const onModes = homeStep === "modes" || userOpen;
  // Desktop "Mi usuario": two boxes like a mode's menu and its ranking (the
  // notices on the right)
  const userSplit = userOpen && !isMobileUa && !historyOpen;
  // Desktop, the first visit: two boxes too, the name on the left and,
  // on the right, what can be played (the modes, one after another)
  // The first visit's home (the name, or ENTRAR)
  const welcomeHome = welcome && homeStep === "modes" && !userOpen;
  const welcomeSplit =
    welcome && !userOpen && homeStep === "modes" && !isMobileUa;
  // The mode picker with a player: "Mi usuario" and, beside it, the other
  // actions (join, how to play, download) in their own box
  const userRow = homeStep === "modes" && !userOpen && !welcome;
  // Each view of the home comes in like the BABEL screens: from the right
  // going in (a mode, joining, "Mi usuario", the ranking), from the left
  // coming back; the mode's badge pops
  // (a mode's ranking tab is one more option of its menu, like solo / sala:
  // only what's under the options changes, the screen doesn't come in again)
  // (FIESTA's crear / unirse are tabs of its menu: switching them is not
  // a new screen, nothing slides in)
  const homeView = historyOpen
    ? "history"
    : userOpen
    ? "user"
    : homeStep === "modes"
      ? "modes"
      : joinMode && !(ROOM_ONLY.includes(gameMode) && !joinFromModes)
        ? "join"
        : // (FIESTA on phones, second step: one more screen, its boxes
          // slide in like a mode's menu)
          fiestaStep === 2 &&
            isMobileUa &&
            ROOM_ONLY.includes(gameMode) &&
            !joinMode
          ? "fiesta-step2"
          : `menu-${gameMode}`;
  const homeDepth =
    { modes: 0, user: 1, history: 1.5, "fiesta-step2": 1.5, join: 2 }[homeView] ?? 1;
  const homeRef = useSlideIn<HTMLDivElement>(homeView, homeDepth, {
    items:
      ".home__container > :not(.mode-picker, .home-welcome), .mode-picker__title, .mode-picker .mode-tile, .home-welcome > *, .ranking--lg, .mobile-ranking-view > *, .fiesta-settings > *",
    pop: ".mode-head__badge",
  });
  // (joining from the mode picker: the game, not the last mode)
  const howToMode =
    homeStep === "modes" || (joinMode && joinFromModes) ? "lexio" : gameMode;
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
      {/* The mode picker: the game; a mode's menu: that mode */}
      {t(`gameStart.howToPlayIn.${howToMode}`)}
    </button>
  );
  // Phones, INFINITO's menu: CLÁSICO (the old infinite, after a notice);
  // desktop: a tab of its own instead (see classicTab)
  const classicButton = homeStep === "menu" &&
    !joinMode &&
    gameMode === "arcade" &&
    isMobileUa && (
      <button
        type="button"
        className="btn btn--sm btn--ghost classic-btn"
        onClick={() => setClassicOpen(true)}
      >
        {t("arcade.classic")}
      </button>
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
                <UserSection split={userSplit} />
              </Suspense>
            ) : homeStep === "modes" ? (
              <>
                {clanRoom && (
                  <p className="clan-room-hint">
                    {t("clans.pickModeFor", { name: clanRoom })}
                  </p>
                )}
                {welcome ? (
                  <HomeWelcome />
                ) : (
                  <ModePicker
                    onPick={pickMode}
                    dailyPlayed={playedCheck ?? undefined}
                    dailyReady={!!dailyChallenge}
                  />
                )}
                {userRow && (
                  <div className="home-user-row">
                    <UserTile />
                    <div className="home-side">
                      {joinButton}
                      {howToButton}
                      {installButton}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <>
                <ModeHeader
                  mode={gameMode}
                  onBack={
                    fiestaTwoSteps && fiestaStep === 2
                      ? () => setFiestaStep(1)
                      : joinMode &&
                          !joinFromModes &&
                          !ROOM_ONLY.includes(gameMode)
                        ? () => handleModeChange("single")
                        : () => {
                            setJoinFromModes(false);
                            backToModes();
                          }
                  }
                  joining={joinMode && !fiestaTabs}
                />
                {/* Alone or a room (modes with rooms; joining has its button);
                      phones: the mode's ranking as one more option */}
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
                  (ROOM_MODES.includes(gameMode) || isMobileUa) && (
                    <PlayersSelector
                      mode={startMode}
                      onModeChange={(m) => {
                        setMenuTab("play");
                        setClassicTabOn(false);
                        handleModeChange(m);
                      }}
                      onDifficultyChange={handleDifficultyChange}
                      enableMulti={ROOM_MODES.includes(gameMode)}
                      enableJoin={false}
                      ranking={
                        isMobileUa
                          ? {
                              active: menuTab === "ranking",
                              onSelect: () => setMenuTab("ranking"),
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
                {rankingTab ? (
                  <div className="score__container--box dark w100 mobile-ranking">
                    {rankingPanel}
                    {retryNote}
                  </div>
                ) : (
                  <>
                    {/* Each mode's options, stacked in the same space: the box keeps
                  the tallest one's height, so it doesn't jump when switching */}
                    <div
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
                          <DailyChallengeInfo challenge={dailyChallenge} />
                        ) : (
                          <DifficultySelector
                            gameDifficulty={gameDifficulty}
                            onDifficultyChange={handleDifficultyChange}
                          />
                        )}
                        {/* The words' language (the same as in "MI USUARIO"; no
                            daily challenge in English) */}
                        {/* Who it's saved as (accounts with clans), beside it */}
                        {!savedHere && (
                          <PlayAsPicker
                            aside={!isDailyChallengeSelected && soloLanguagePicker(false)}
                            alone={!isDailyChallengeSelected && soloLanguagePicker(true)}
                          />
                        )}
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
                                <p className="mode-room-note">
                                  {t("fiesta.home.mainScreenOnly")}
                                </p>
                                {roomLanguagePicker}
                              </div>
                            </>
                          )
                        ) : (
                          <div className="room-create-line">
                          {/* The screen, picked like the language: the title
                             on top, two options */}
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
                          {roomLanguagePicker}
                          </div>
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
                          <div className="room-code-field">
                            <input
                              type="text"
                              placeholder={t("gameStart.roomCode")}
                              value={joinCode}
                              maxLength={6}
                              autoCapitalize="characters"
                              autoComplete="off"
                              autoCorrect="off"
                              spellCheck={false}
                              enterKeyHint="go"
                              onChange={(e) => {
                                setCodeError(false);
                                setJoinError(null);
                                setJoinCode(
                                  e.target.value
                                    .toUpperCase()
                                    .replace(/[^A-Z0-9]/g, ""),
                                );
                              }}
                              onKeyDown={handleKeyDown}
                            />
                            {canScanQr && (
                              <button
                                type="button"
                                className="btn btn--sm room-code-field__scan"
                                onClick={() => setScannerOpen(true)}
                                aria-label={t("gameStart.scanQr")}
                                title={t("gameStart.scanQr")}
                              >
                                {/* camera icon */}
                                <svg viewBox="0 0 24 24" aria-hidden="true">
                                  <path
                                    fill="currentColor"
                                    d="M9 3 7.2 5H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3.2L15 3H9zm3 5a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"
                                  />
                                </svg>
                              </button>
                            )}
                          </div>
                          <small
                            className={`txt-center lost ${codeError || joinError ? "" : "op-0"}`}
                          >
                            {codeError
                              ? t("gameStart.invalidCode")
                              : joinError || "\u00a0"}
                          </small>
                        </div>
                      </div>
                    </div>
                    {/* What the selected mode is, right above "empezar" */}
                    {/* Alone or creating a room: the same text */}
                    {/* (not with a game saved: its box says enough) */}
                    {!joinMode && !classicTab && !savedHere && !(fiestaTwoSteps && fiestaStep === 2) && (
                      <p className={`mode-explain mode-explain--${gameMode}`}>
                        {/* The mode's name first, in its colour */}
                        <b className="mode-explain__mode">
                          {t(`modes.${gameMode}`)}:
                        </b>{" "}
                        {t(`home.explain.${gameMode}`)}
                      </p>
                    )}
                  </>
                )}
              </>
            )}
            {/* Modes with rooms: joining one is always at hand (phones:
                  its own row; desktop: next to "cómo jugar", under "empezar") */}
            {/* (the mode picker with a player and "Mi usuario" have them
                  in their own places) */}
            {/* (not over a mode's ranking tab) */}
            {!userRow && !userOpen && !rankingTab && !welcomeHome && (
              <>
                {isMobileUa && joinButton}
                <div className="h-section gap-xs f-jc-c secondary-actions">
                  {/* (not on CLÁSICO's tab: they are INFINITO's) */}
                  {!isMobileUa && !classicTab && joinButton}
                  {/* (not with a game saved: fewer things around it) */}
                  {!classicTab && !savedHere && howToButton}
                  {classicButton}
                  {/* Phones: the (long) "cómo jugar a…" alone in its row */}
                  {/* (the welcome: both in one line) */}
                  {isMobileUa && !welcome && (
                    <span className="secondary-actions__break" />
                  )}
                  {/* "Descargar": only on the home (the mode picker) */}
                  {homeStep === "modes" && installButton}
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
            <UserBadge />
            {/* Top-right corner: "¿Falta algo?" next to the sound button */}
            <div className="panel-actions">
              <HelpButton onClick={() => setFeedbackOpen(true)} />
              <FullscreenButton />
              <GameSound />
            </div>
          </>
        )}
      </div>
      {/* Mobile: outside the panel, stuck to the bottom of the screen */}
      {isMobileUa && !onModes && (
        <div className={`screen-actions ${savedHere ? "screen-actions--stack" : ""}`}>{startButton}</div>
      )}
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
            isOpen={howToPlayModal}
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
