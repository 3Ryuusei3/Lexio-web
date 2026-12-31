import { useState } from "react";
import ClanJoinPrompt from "../../atoms/ClanJoinPrompt";
import { useTranslation } from "react-i18next";

import SegmentedTabs from "../../atoms/SegmentedTabs";
import TopScores from "../../atoms/TopScores";
import DifficultyTag from "../../atoms/DifficultyTag";
import { BabelSideTower } from "../../atoms/BabelTower";
import BabelTowerButton from "../../atoms/BabelTowerButton";
import FitText from "../../atoms/FitText";
import PointsWords from "../../atoms/PointsWords";
import useLastWordsWithNames from "../../hooks/useLastWordsWithNames";
import StatBox from "../../atoms/StatBox";
import BabelPanel from "../../atoms/BabelPanel";
import BabelBestCards from "./BabelBestCards";
import BabelCardGains from "./BabelCardGains";
import BabelScoreBreakdown from "./BabelScoreBreakdown";
import PointsWindow from "../../atoms/PointsWindow";
import { PointsSum } from "./BabelPointsDetail";
import BabelPanelActions from "./BabelPanelActions";
import useBabelSound from "../../modes/babel/useBabelSound";
import useKeepFloorWords from "../../modes/babel/floorWords";
import winSound from "../../assets/sounds/win.mp3";
import gameOverSound from "../../assets/sounds/gameover.mp3";
import { useClimbing } from "../../modes/babel/climbing";
import useEventRewards, { useCardCount } from "../../modes/babel/useEventRewards";
import useBabelStore from "../../store/useBabelStore";
import { useLeaderPress, useLeaderStep } from "../../realtime/roomLeader";
import useGameStore from "../../store/useGameStore";
import useGameFields from "../../store/useGameFields";
import useMobileLayout from "../../hooks/useMobileLayout";
import { resetBabelRun, startBabelRun } from "../../modes/babel/controller";
import { goalPoints } from "../../modes/babel/economy";
import { BOSS_FLOOR } from "../../modes/babel/floors";
import { requestExit } from "../../utils/leaveToHome";
import { saveRoomSession } from "../../realtime/roomSession";
import { useRoomRealtimeStore } from "../../realtime/roomRealtime";
import useRoomManager from "../../hooks/useRoomManager";
import { resetProgress } from "../../hooks/useRoomSync";
import { showToast } from "../../atoms/Toast";
import BabelScroll from "../../atoms/BabelScroll";
import { primeMobileKeyboard } from "../../utils/mobileKeyboard";
import { soloPlayName } from "../../utils/soloName";
import { navigate } from "../../utils/navigation";

const formatDuration = (ms: number) => {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

const NO_SCORE = { coins: 0, noErrors: false };

/** End of a BABEL run: score breakdown, cards and the mode's ranking */
export default function BabelSummary() {
  const { t, i18n } = useTranslation();
  const num = (n: number) =>
    new Intl.NumberFormat(i18n.language, {
      useGrouping: "always",
    } as unknown as Intl.NumberFormatOptions).format(n);
  const isMobile = useMobileLayout();
  const won = useBabelStore((s) => s.won);
  const floor = useBabelStore((s) => s.floor);
  const score = useBabelStore((s) => s.score);
  const durationMs = useBabelStore((s) => s.durationMs);
  const allCards = useBabelStore((s) => s.cards);
  const cardCount = useCardCount();
  const events = useEventRewards();
  const coins = useBabelStore((s) => s.coins);
  const results = useBabelStore((s) => s.results);
  const {
    gameDifficulty,
    playerName,
    setMode,
    players,
    role,
  } = useGameFields(
    "gameDifficulty",
    "playerName",
    "setMode",
    "players",
    "role",
  );
  const roomManager = useRoomManager();
  const roomName = useRoomRealtimeStore((s) => s.room?.name);
  const multi = players === "multi";
  const [creating, setCreating] = useState(false);
  // Rooms: the group's name in the ranking
  const rankedName = multi ? roomName || playerName : soloPlayName();
  const [tab, setTab] = useState<"score" | "ranking" | "cards">("score");
  const lastWords = useLastWordsWithNames(useGameStore((s) => s.lastLevelWords), multi);
  const wordScores = useBabelStore((s) => s.wordScores);
  const reached = won ? BOSS_FLOOR : floor;
  // (given up: the last result is another floor's)
  useKeepFloorWords(results[results.length - 1]?.floor === reached ? results.length - 1 : -1, lastWords, wordScores, allCards);
  // (won: the fanfare is the crown's, on the tower's animation, BabelClimb)
  const [crowning] = useState(() => won && useClimbing.getState().on);
  useBabelSound(crowning ? null : won ? winSound : gameOverSound);
  const perfectCount = results.filter((r) => r.perfect).length;

  const goHome = () => {
    if (multi) {
      requestExit();
      return;
    }
    resetBabelRun();
    setMode("start");
  };

  /** Room host: a new BABEL room for the same group (players follow it) */
  const roomRematch = async () => {
    const g = useGameStore.getState();
    if (!g.roomCode || creating) return;
    setCreating(true);
    const newCode = roomManager.generateRoomCode();
    const result = await roomManager.createNewRoomForRematch(
      g.roomCode,
      newCode,
      g.playerName,
      g.gameDifficulty,
      g.hostPlays ? g.groupName : undefined,
      "babel",
    );
    if (result.error || !result.data) {
      showToast(t("babel.room.rematchError"), "error");
      setCreating(false);
      return;
    }
    g.setRoomCode(result.data.roomCode);
    g.setRoomId(result.data.roomId);
    g.setPlayerId(result.data.playerId);
    saveRoomSession({
      code: result.data.roomCode,
      roomId: result.data.roomId,
      playerId: result.data.playerId,
      name: g.playerName,
      role: "host",
    });
    resetProgress();
    resetBabelRun();
    navigate(`/game?id=${newCode}`);
    setMode("room");
  };

  // Whoever was made captain can ask for another game too
  useLeaderStep("again", creating ? null : () => void roomRematch());
  const lead = useLeaderPress("again");

  const lastResult = results[results.length - 1];
  // The floor that couldn't be climbed: how far it got (the boss: its life)
  const missed = !won && lastResult?.goal && goalPoints(lastResult) < lastResult.goal ? lastResult : null;

  // The sum, its multiplier and the final score; what they are made of, in
  // its window (the whole breakdown on the screen was too much at once)
  const [detail, setDetail] = useState(false);
  const total = score && (
    <div className="babel-end-total">
      <PointsSum sum={num(score.subtotal)} mult={score.multiplier} onOpen={() => setDetail(true)} />
      <div className="points-bar">
        <span>{t("arcade.end.finalScore")}</span>
        <b>{num(score.total)}</b>
      </div>
    </div>
  );

  const ranking = (
    <div className="score__container--box dark babel-summary__ranking">
      <TopScores
        end
        mode="babel"
        difficulty={gameDifficulty}
        ownGame={
          score
            ? { name: rankedName, score: score.total, level: reached }
            : undefined
        }
      />
    </div>
  );

  // What each card gave to the score (asked for by the user: which ones had
  // been worth it wasn't said anywhere)
  const run = { cards: allCards, floors: results, events, score: score ?? NO_SCORE, total: score?.total ?? 0 };
  const gains = (
    <BabelPanel tone="cyan" label={t("babel.gains.title")} className="babel-gains-panel">
      <BabelCardGains run={run} />
    </BabelPanel>
  );

  // (phones: with the tower's button beside them there is less room)
  const label = (key: string) => (isMobile ? <FitText>{t(key)}</FitText> : t(key));
  const actions = (
    <div className="babel-summary__actions">
      <button type="button" className="btn btn--ghost" onClick={goHome}>
        {label("babel.summary.exit")}
      </button>
      {!multi ? (
        <button
          type="button"
          className="btn btn--babel"
          onClick={() => {
            // This tap opens the keyboard for floor 1 (phones)
            primeMobileKeyboard();
            startBabelRun();
          }}
        >
          {label("babel.summary.playAgain")}
        </button>
      ) : role === "host" || lead.leads ? (
        <button
          type="button"
          className="btn btn--babel"
          onClick={role === "host" ? () => void roomRematch() : lead.press}
          disabled={creating || lead.busy}
        >
          {label("babel.summary.playAgain")}
        </button>
      ) : (
        <button type="button" className="btn btn--babel" disabled>
          {t("babel.room.waitingHost")}
        </button>
      )}
      {/* (phones: the tower is seen from here, also at the end) */}
      <BabelTowerButton />
    </div>
  );

  const stats = (
    <div className="stat-grid babel-v4-stats babel-summary__stats">
      <StatBox
        accent={won ? "green" : "red"}
        label={t("babel.summary.reachedShort")}
        value={`${reached}/10`}
        size="sm"
      />
      {missed && (
        <StatBox
          accent="orange"
          label={t(reached >= BOSS_FLOOR ? "babel.stats.boss" : "common.goal")}
          value={`${goalPoints(missed)}/${missed.goal}`}
          size="sm"
        />
      )}
      <StatBox
        accent="cyan"
        label={t("babel.summary.duration")}
        value={formatDuration(durationMs)}
        size="sm"
      />
      {/* (phones: three in one row) */}
      {(!isMobile || !missed) && (
        <StatBox
          accent="green"
          label={t(isMobile ? "arcade.end.perfect" : "babel.summary.perfects")}
          value={perfectCount}
          size="sm"
        />
      )}
      {!isMobile && (
        <StatBox
          accent="orange"
          label={t("babel.coins")}
          value={coins}
          size="sm"
        />
      )}
    </div>
  );

  const words = (
    <div className="babel-v4-words">
      <PointsWords
        why
        words={lastWords}
        scores={wordScores}
        total={Object.values(wordScores).reduce((n, s) => n + s.p, 0)}
        prefix={`${t("babel.floor")} ${reached}`}
        playerName={multi ? playerName : undefined}
      />
    </div>
  );

  return (
    <>
      <div className="game__container game__container--lost babel-screen babel-screen--v4 babel-screen--end">
        <BabelPanelActions />
        {!isMobile && (
          <div className="difficulty-tag">
            <DifficultyTag gameDifficulty={gameDifficulty} />
          </div>
        )}
        <h1
          className={`screen-ribbon ${won ? "screen-ribbon--green" : "screen-ribbon--pink"}`}
        >
          {won ? t("babel.summary.won") : t("babel.summary.lost")}
        </h1>
        <BabelScroll>
          <BabelSideTower floor={reached} passed={won} lost={!won} crowned={won} />
          {isMobile ? (
            <>
              <SegmentedTabs
                tabs={[
                  { key: "score", label: t("babel.tabs.summary") },
                  { key: "ranking", label: t("babel.tabs.ranking") },
                  {
                    key: "cards",
                    label: t("babel.tabs.cards", { n: cardCount }),
                  },
                ]}
                active={tab}
                onChange={setTab}
              />
              {tab === "score" ? (
                <>
                  {stats}
                  <div className="babel-v4-panels">
                    {words}
                    {total}
                  </div>
                </>
              ) : tab === "ranking" ? (
                ranking
              ) : (
                gains
              )}
            </>
          ) : (
            <>
              {stats}
              <div className="babel-v4-panels babel-v4-panels--end">
                <div className="babel-end-main">
                  {words}
                  {total}
                </div>
                {/* The ranking needs the width (three columns cut the names);
                    the cards, in a window of their own */}
                <div className="babel-end-side">
                  <BabelBestCards run={run} />
                  {ranking}
                </div>
              </div>
            </>
          )}
          {multi && <ClanJoinPrompt />}
          {!isMobile && <div className="babel-v4-actions">{actions}</div>}
        </BabelScroll>
      </div>
      {isMobile && <div className="screen-actions">{actions}</div>}
      {detail && score && (
        <PointsWindow title={t("arcade.end.finalScore")} onClose={() => setDetail(false)}>
          <BabelScoreBreakdown score={score} results={results} cards={allCards} coins={coins} full />
        </PointsWindow>
      )}
    </>
  );
}
