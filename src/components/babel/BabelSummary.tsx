import { useState } from "react";
import ClanJoinPrompt from "../../atoms/ClanJoinPrompt";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import SegmentedTabs from "../../atoms/SegmentedTabs";
import TopScores from "../../atoms/TopScores";
import DifficultyTag from "../../atoms/DifficultyTag";
import BabelTower from "../../atoms/BabelTower";
import { formatMultiplier } from "../../atoms/BabelCard";
import WordListDisplay from "../../atoms/WordListDisplay";
import StatBox from "../../atoms/StatBox";
import BabelPanel from "../../atoms/BabelPanel";
import { BabelCardsPanel } from "./BabelPanels";
import BabelOwnedCards from "./BabelOwnedCards";
import BabelPanelActions from "./BabelPanelActions";
import useBabelSound from "../../modes/babel/useBabelSound";
import winSound from "../../assets/sounds/win.mp3";
import gameOverSound from "../../assets/sounds/gameover.mp3";
import useBabelStore from "../../store/useBabelStore";
import useGameStore from "../../store/useGameStore";
import useMobileLayout from "../../hooks/useMobileLayout";
import { resetBabelRun, startBabelRun } from "../../modes/babel/controller";
import {
  CARD_BY_ID,
  cardMultiplier,
  computeEffects,
  listedCards,
} from "../../modes/babel/cards";
import { BOSS_FLOOR } from "../../modes/babel/floors";
import { requestExit } from "../../utils/leaveToHome";
import { saveRoomSession } from "../../realtime/roomSession";
import { useRoomRealtimeStore } from "../../realtime/roomRealtime";
import useRoomManager from "../../hooks/useRoomManager";
import { resetProgress } from "../../hooks/useRoomSync";
import { showToast } from "../../atoms/Toast";
import {
  BOSS_BONUS,
  climbMultiplier,
  COIN_VALUE,
  legacyScore,
  perfectBonus,
  floorsPassed,
} from "../../modes/babel/economy";
import BabelScroll from "../../atoms/BabelScroll";
import { primeMobileKeyboard } from "../../utils/mobileKeyboard";
import { soloPlayName } from "../../utils/soloName";

const formatDuration = (ms: number) => {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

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
  // (the bonuses have their own list)
  const cards = listedCards(allCards);
  const coins = useBabelStore((s) => s.coins);
  const bossId = useBabelStore((s) => s.bossId);
  const results = useBabelStore((s) => s.results);
  const { gameDifficulty, playerName, setMode, players, role } = useGameStore();
  const navigate = useNavigate();
  const roomManager = useRoomManager();
  const roomName = useRoomRealtimeStore((s) => s.room?.name);
  const multi = players === "multi";
  const [creating, setCreating] = useState(false);
  // Rooms: the group's name in the ranking
  const rankedName = multi ? roomName || playerName : soloPlayName();
  const [tab, setTab] = useState<"score" | "ranking" | "cards">("score");
  const lastLevelWords = useGameStore((s) => s.lastLevelWords);
  const reached = won ? BOSS_FLOOR : floor;
  useBabelSound(won ? winSound : gameOverSound);
  const pacts = cards.filter((c) => CARD_BY_ID[c.id]?.kind === "pact");
  const climbed = floorsPassed(results);

  const perfectCount = results.filter((r) => r.perfect).length;
  const coinsEarned = results.reduce((s, r) => s + r.coins, 0);
  const timeLeft = results
    .filter((r) => !r.boss)
    .reduce((s, r) => s + r.timeLeft, 0);
  const bossResult = results.find((r) => r.boss);

  const rows: { label: string; detail?: string; value: number }[] = score
    ? [
        { label: t("babel.summary.letters"), value: score.letters },
        {
          label: t("babel.summary.climb"),
          detail: t("babel.summary.climbDetail", { n: climbed }),
          value: score.climb ?? 0,
        },
        {
          label: t("babel.summary.coinsEarned"),
          detail: t("babel.summary.coinsEarnedDetail", { n: coinsEarned }),
          value: score.coinsEarned ?? 0,
        },
        {
          label: t("babel.summary.time"),
          detail: t("babel.summary.timeDetail", { s: timeLeft }),
          value: score.time,
        },
        {
          label: t("babel.summary.perfects"),
          detail: `${perfectCount} × ${perfectBonus(computeEffects(allCards))}`,
          value: score.perfects,
        },
        { label: t("babel.summary.bet"), value: score.bet },
        { label: t("babel.summary.floorCards"), value: score.cards },
        {
          label: t("babel.summary.boss"),
          detail: bossResult
            ? t("babel.summary.bossDetail", {
                bonus: BOSS_BONUS,
                s: bossResult.timeLeft,
              })
            : undefined,
          value: score.boss,
        },
        {
          label: t("babel.summary.coinsRow"),
          detail: `${coins} × ${COIN_VALUE}`,
          value: score.coins,
        },
      ].filter((r) => r.value !== 0)
    : [];

  const goHome = () => {
    if (multi) {
      requestExit(navigate);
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

  const lastResult = results[results.length - 1];
  const short =
    !won && lastResult?.goal
      ? Math.max(0, lastResult.goal - lastResult.points)
      : null;

  const breakdown = score && (
    <BabelPanel
      label={t("babel.summary.scoreTitle")}
      className="babel-summary__box"
    >
      <ul className="babel-summary__rows">
        {rows.map((r) => (
          <li key={r.label} className="babel-row">
            <span>
              {r.label} {r.detail && <small>{r.detail}</small>}
            </span>
            <b>{r.value > 0 ? `+${num(r.value)}` : num(r.value)}</b>
          </li>
        ))}
        <li className="babel-row babel-row--sub">
          <span>{t("babel.summary.subtotal")}</span>
          <b>{num(score.subtotal)}</b>
        </li>
        {score.multiplier !== 1 && (
          <li className="babel-row babel-row--mult">
            <span>
              {t("babel.summary.multiplier")}{" "}
              <small>
                {[
                  ...(climbed
                    ? [
                        t("babel.score.climbMult", {
                          n: climbed,
                          x: formatMultiplier(climbMultiplier(results, computeEffects(cards))),
                        }),
                      ]
                    : []),
                  ...pacts.map(
                    (p) =>
                      `${t(`babel.cards.${p.id}.name`)} ×${formatMultiplier(cardMultiplier(p))}`,
                  ),
                  // (each floor with the pacts it was played with)
                  ...(pacts.length && !legacyScore(results) ? [t("babel.summary.pactsPerFloor")] : []),
                  ...(score.noErrors ? [t("babel.summary.noErrors")] : []),
                ].join(" · ")}
              </small>
            </span>
            <b>×{formatMultiplier(score.multiplier)}</b>
          </li>
        )}
        <li className="babel-row babel-row--total">
          <span>{t("babel.summary.total")}</span>
          <b>{num(score.total)}</b>
        </li>
      </ul>
    </BabelPanel>
  );

  const ranking = (
    <div className="score__container--box dark babel-summary__ranking">
      <TopScores
        periodTabs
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

  const actions = (
    <div className="babel-summary__actions">
      <button type="button" className="btn btn--ghost" onClick={goHome}>
        {t("babel.summary.exit")}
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
          {t("babel.summary.playAgain")}
        </button>
      ) : role === "host" ? (
        <button
          type="button"
          className="btn btn--babel"
          onClick={() => void roomRematch()}
          disabled={creating}
        >
          {t("babel.summary.playAgain")}
        </button>
      ) : (
        <button type="button" className="btn btn--babel" disabled>
          {t("babel.room.waitingHost")}
        </button>
      )}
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
      <StatBox
        accent="yellow"
        label={t("babel.summary.total")}
        value={score ? num(score.total) : "—"}
        size="sm"
      />
      <StatBox
        accent="cyan"
        label={t("babel.summary.duration")}
        value={formatDuration(durationMs)}
        size="sm"
      />
      {!isMobile && (
        <StatBox
          accent="green"
          label={t("babel.summary.perfects")}
          value={perfectCount}
          size="sm"
        />
      )}
      {!isMobile &&
        (short !== null ? (
          <StatBox
            accent="orange"
            label={t("babel.life.short")}
            value={t("babel.life.shortValue", { n: short })}
            size="sm"
          />
        ) : (
          <StatBox
            accent="orange"
            label={t("babel.coins")}
            value={coins}
            size="sm"
          />
        ))}
    </div>
  );

  const words = (
    <div className="babel-v4-words">
      <WordListDisplay
        lastLevelWords={lastLevelWords}
        columns={!isMobile && lastLevelWords.length > 12 ? 4 : 3}
        title={`${t("common.lastWords")} · ${t("babel.floor")} ${reached}`}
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
          <BabelTower
            floor={reached}
            passed={won}
            lost={!won}
            noShop={computeEffects(allCards).noShop}
            className="babel-box-tower"
          />
          {won && bossId && (
            <p className="babel-summary__boss">
              {t("babel.boss")}: {t(`babel.bosses.${bossId}.name`)}
            </p>
          )}

          {isMobile ? (
            <>
              <SegmentedTabs
                tabs={[
                  { key: "score", label: t("babel.tabs.summary") },
                  { key: "ranking", label: t("babel.tabs.ranking") },
                  {
                    key: "cards",
                    label: t("babel.tabs.cards", { n: allCards.length }),
                  },
                ]}
                active={tab}
                onChange={setTab}
              />
              {tab === "score" ? (
                <>
                  {stats}
                  <div className="babel-v4-panels">
                    {breakdown}
                    {words}
                  </div>
                </>
              ) : tab === "ranking" ? (
                ranking
              ) : (
                <BabelOwnedCards split />
              )}
            </>
          ) : (
            <>
              {stats}
              <div className="babel-v4-panels babel-v4-panels--end">
                {breakdown}
                <div className="babel-v4-stack">
                  {words}
                  <BabelCardsPanel />
                </div>
                {ranking}
              </div>
            </>
          )}
          {multi && <ClanJoinPrompt />}
          {!isMobile && <div className="babel-v4-actions">{actions}</div>}
        </BabelScroll>
      </div>
      {isMobile && <div className="screen-actions">{actions}</div>}
    </>
  );
}
