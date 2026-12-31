/**
 * SPRINT's end. Alone and COOPERATIVO, the last run (SprintFinish) and two
 * screens like INFINITO's: first
 * the points level by level, then the numbers, the levels (each opens its
 * words) and the ranking. VERSUS: the podium and everyone's numbers.
 */
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import BackHomeButton from "../../atoms/BackHomeButton";
import ClanJoinPrompt from "../../atoms/ClanJoinPrompt";
import DifficultyTag from "../../atoms/DifficultyTag";
import FullscreenButton from "../../atoms/FullscreenButton";
import GameSound from "../../atoms/GameSound";
import HelpButton from "../../atoms/HelpButton";
import SegmentedTabs from "../../atoms/SegmentedTabs";
import StatBox from "../../atoms/StatBox";
import { showToast } from "../../atoms/Toast";
import TopScores from "../../atoms/TopScores";
import WordFeedbackModal from "../../atoms/WordFeedbackModal";
import FitText from "../../atoms/FitText";
import useMobileLayout from "../../hooks/useMobileLayout";
import useRoomManager from "../../hooks/useRoomManager";
import { resetProgress } from "../../hooks/useRoomSync";
import { useRoomRealtimeStore } from "../../realtime/roomRealtime";
import { saveRoomSession } from "../../realtime/roomSession";
import { useLeaderPress, useLeaderStep } from "../../realtime/roomLeader";
import useGameStore from "../../store/useGameStore";
import useSprintStore, { isSprintRecord } from "../../store/useSprintStore";
import { boardWordsOf } from "../../modes/sprint/controller";
import { laneScore } from "../../modes/sprint/engine";
import { leaveToHome } from "../../utils/leaveToHome";
import { primeMobileKeyboard } from "../../utils/mobileKeyboard";
import { sfx } from "../../utils/sfx";
import { soloPlayName } from "../../utils/soloName";
import SprintFinish from "./SprintFinish";
import { notePlayed, wasPlayed } from "./played";
import SprintLevels, { SprintLevelWords, SprintPoints, useLevels } from "./SprintLevels";
import { SprintPodium, SprintTile, StandingsTable, fmt, useStandings } from "./parts";
import Chevron from "../../atoms/Chevron";
import { navigate } from "../../utils/navigation";

/** OTRA VEZ. Alone, straight to the countdown; in a room, a new one with
 *  the same group (the phones follow it) */
function usePlayAgain() {
  const { t } = useTranslation();
  const roomManager = useRoomManager();
  const [busy, setBusy] = useState(false);
  const again = async () => {
    const g = useGameStore.getState();
    if (g.players === "single") {
      primeMobileKeyboard();
      resetProgress();
      g.setMode("loading");
      return;
    }
    if (busy || !g.roomCode) return;
    setBusy(true);
    try {
      const code = roomManager.generateRoomCode();
      const { data, error } = await roomManager.createNewRoomForRematch(
        g.roomCode,
        code,
        g.playerName,
        g.gameDifficulty,
        g.hostPlays ? g.groupName : undefined,
        "sprint",
      );
      if (error || !data) throw error ?? new Error("no room");
      g.setRoomCode(data.roomCode);
      g.setRoomId(data.roomId);
      g.setPlayerId(data.playerId);
      saveRoomSession({
        code: data.roomCode,
        roomId: data.roomId,
        playerId: data.playerId,
        name: g.playerName,
        role: "host",
      });
      resetProgress();
      navigate(`/game?id=${code}`);
      g.setMode("room");
    } catch (e) {
      console.error("SPRINT rematch:", e);
      showToast(t("room.errors.newRoom"), "error");
      setBusy(false);
    }
  };
  return { again, busy };
}

export default function SprintEnd() {
  const { t, i18n } = useTranslation();
  const isMobile = useMobileLayout();
  const kind = useSprintStore((s) => s.kind);
  const runId = useSprintStore((s) => s.runId);
  const lane = useSprintStore((s) => s.lane);
  const boards = useSprintStore((s) => s.boards);
  const players = useSprintStore((s) => s.players);
  const bestBefore = useSprintStore((s) => s.bestBefore);
  const difficulty = useGameStore((s) => s.gameDifficulty);
  const playerName = useGameStore((s) => s.playerName);
  const me = useGameStore((s) => s.playerId);
  const isPhone = useGameStore((s) => s.players === "multi" && s.role === "player");
  const groupName = useRoomRealtimeStore((s) => s.room?.name ?? null);
  const rows = useStandings();
  const { again, busy: creating } = usePlayAgain();
  // Whoever has the crown can ask for another game too
  useLeaderStep("again", creating ? null : () => void again());
  const lead = useLeaderPress("again");
  const busy = creating || lead.busy;
  const [tab, setTab] = useState<"summary" | "levels" | "ranking">("summary");
  const [feedback, setFeedback] = useState(false);
  // First the points level by level, then everything else
  const [step, setStep] = useState<"points" | "stats">("points");

  const versus = kind === "versus";
  const score = lane ? laneScore(lane) : 0;
  // (COOPERATIVO: the group's)
  const record = !versus && isSprintRecord(score, bestBefore);
  // (seen as it ended: not when coming back to this screen, nor with nothing found)
  const [running, setRunning] = useState(() => !versus && wasPlayed(runId));
  const run = running && !!lane && score > 0;
  useEffect(() => {
    notePlayed("");
    // (the run has its own, in step with it)
    if (!run) sfx(versus || record ? "podium" : "gameover");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A level opened: computers, in the list's place (phones, a window)
  const levels = useLevels();
  const [openLevel, setOpenLevel] = useState<number | null>(null);
  const opened = isMobile ? undefined : levels.find((l) => l.n === openLevel);
  // (what ¿FALTA ALGO? asks about: the board on screen, or the last one)
  const words = useMemo(() => {
    if (opened)
      return opened.words.map((word) => ({
        word,
        guessed: opened.mine.includes(word) || opened.others.includes(word),
      }));
    const board = lane && boards[lane.level - 1];
    return lane && board ? boardWordsOf(board, lane) : [];
  }, [opened, lane, boards]);
  const points = !versus && step === "points" && !!lane;

  const exit = (
    <button type="button" className="btn btn--ghost arcade-actions__exit" onClick={() => leaveToHome()}>
      {t("game.exit")}
    </button>
  );
  const actions = points ? (
    <div className="arcade-actions screen-actions sprint-actions">
      {exit}
      <button
        key="stats"
        type="button"
        className="btn btn--sprint"
        onClick={() => setStep("stats")}
        autoFocus={!isMobile}
      >
        {t("arcade.end.seeStats")}
      </button>
    </div>
  ) : (
    <div className="arcade-actions screen-actions sprint-actions">
      {!versus && lane && (
        <button
          type="button"
          className="btn arcade-actions__back"
          onClick={() => setStep("points")}
          aria-label={t("arcade.end.seePoints")}
        >
          <Chevron className="arcade-actions__chevron" back width={3.5} />
        </button>
      )}
      {exit}
      {isPhone && !lead.leads ? (
        <button type="button" className="btn btn--sprint" disabled>
          {t("game.waitingForHost")}
        </button>
      ) : (
        <button
          key="again"
          type="button"
          className="btn btn--sprint"
          onClick={isPhone ? lead.press : () => void again()}
          disabled={busy}
          autoFocus={!isMobile}
        >
          {busy ? t("game.creatingNewRoom") : t("sprint.again")}
        </button>
      )}
    </div>
  );

  const ranking = !versus && (
    <TopScores
      end
      mode="sprint"
      difficulty={difficulty}
      ownGame={
        lane
          ? { name: kind === "solo" ? soloPlayName() : groupName || playerName, score, level: lane.level }
          : undefined
      }
    />
  );

  const stats = lane && (
    <div className="stat-grid sprint-end__stats">
      <StatBox
        label={t(kind === "coop" ? "sprint.groupPoints" : "common.totalPoints")}
        value={fmt(score, i18n.language)}
        accent="yellow"
        size="sm"
      />
      <StatBox label={t("common.reachedLevel")} value={lane.level} accent="cyan" size="sm" />
      <StatBox label={t("sprint.words")} value={lane.words} accent="green" size="sm" />
      {/* (a first game has no record to compare with) */}
      {bestBefore && (
        <StatBox
          label={t(record ? "sprint.recordBefore" : kind === "coop" ? "sprint.groupRecord" : "sprint.record")}
          value={fmt(bestBefore.score, i18n.language)}
          accent="orange"
          size="sm"
        />
      )}
    </div>
  );

  // COOPERATIVO: what each one gave
  const gave = kind === "coop" && lane && (
    <div className="score__container--box sprint-gave">
      <p>{t("sprint.whoGave")}</p>
      <ol className="sprint-table">
        {[...players]
          .sort((a, b) => (lane.byPlayer[b.id] ?? 0) - (lane.byPlayer[a.id] ?? 0))
          .map((p) => (
            <li key={p.id} className={`player-row ${p.id === me ? "is-me" : ""}`}>
              <SprintTile player={p} />
              <h5 className="sprint-table__name">
                <FitText>{p.name}</FitText>
              </h5>
              <h5 className="sprint-table__points">{fmt(lane.byPlayer[p.id] ?? 0, i18n.language)}</h5>
            </li>
          ))}
      </ol>
    </div>
  );

  return (
    <>
      <div className={`game__container game__container--lost sprint-end sprint-end--${kind}`}>
        <div className="difficulty-tag">
          <DifficultyTag gameDifficulty={difficulty} />
        </div>
        <h1 className="screen-ribbon room-mode--sprint">
          {versus ? t("sprint.podium") : record ? t("sprint.newRecord") : t("game.timeUpSign")}
        </h1>
        {versus ? (
          <div className="sprint-end__versus">
            <SprintPodium rows={rows} />
            <StandingsTable rows={rows} />
          </div>
        ) : !lane ? (
          <p className="txt-center unguessed">{t("lobby.loadingSummary")}</p>
        ) : points ? (
          <SprintPoints score={score} />
        ) : (
          <>
            {isMobile && (
              <SegmentedTabs
                tabs={[
                  { key: "summary", label: t("common.summary") },
                  // (alone the summary is only the numbers: the levels, under them)
                  ...(kind === "solo" ? [] : [{ key: "levels" as const, label: t("sprint.levels") }]),
                  { key: "ranking", label: t("common.ranking") },
                ]}
                active={tab}
                onChange={setTab}
              />
            )}
            {(!isMobile || tab === "summary") && stats}
            <div className="sprint-end__panels">
              {/* (phones: a tab each, all together was too much) */}
              {isMobile && tab === "summary" && gave}
              {isMobile && tab === (kind === "solo" ? "summary" : "levels") && <SprintLevels open={openLevel} onOpen={setOpenLevel} />}
              {!isMobile && (
                <div className="sprint-end__left">
                  {opened ? (
                    <SprintLevelWords level={opened} last={levels.length} onOpen={setOpenLevel} />
                  ) : (
                    <>
                      {gave}
                      <SprintLevels open={openLevel} onOpen={setOpenLevel} />
                    </>
                  )}
                </div>
              )}
              {(!isMobile || tab === "ranking") && (
                <div className={`score__container--box pos-rel sprint-end__ranking ${isMobile ? "dark w100 mobile-ranking" : ""}`}>
                  {ranking}
                </div>
              )}
            </div>
          </>
        )}
        {kind !== "solo" && <ClanJoinPrompt />}
        {!isMobile && actions}
        <BackHomeButton className="back-control--corner" />
        <div className="panel-actions">
          <HelpButton onClick={() => setFeedback(true)} />
          <FullscreenButton />
          <GameSound />
        </div>
        <WordFeedbackModal
          isOpen={feedback}
          setModalOpen={setFeedback}
          lastLevelWords={words}
          difficulty={difficulty}
          roomName={playerName}
        />
      </div>
      {/* Phones: outside the panel, stuck to the bottom of the screen */}
      {isMobile && actions}
      {run && lane && (
        <SprintFinish
          lane={lane}
          best={bestBefore}
          group={kind === "coop"}
          record={record}
          onDone={() => setRunning(false)}
        />
      )}
    </>
  );
}
