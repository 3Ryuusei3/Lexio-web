/**
 * INFINITO arcade's end, two screens: first the level it ended in, as any
 * other level's points (its words, then what they gave; asked for by the
 * user: nothing about the eras); then the stats like BABEL's: five numbers
 * (the last goal among them), where the points came from and the ranking.
 */
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import StatBox from "../../atoms/StatBox";
import SegmentedTabs from "../../atoms/SegmentedTabs";
import useArcadeStore from "../../store/useArcadeStore";
import useGameStore from "../../store/useGameStore";
import useMobileLayout from "../../hooks/useMobileLayout";
import { zeroScore, type RoundOutcome } from "../../modes/arcade/run";
import { Shell, WaitingForHost } from "./ArcadeBetween";
import { fmtNum } from "./ArcadeParts";
import ArcadeScoreBreakdown from "./ArcadeScoreBreakdown";
import Chevron from "../../atoms/Chevron";
import ArcadeLevelScore from "./ArcadeLevelScore";
import LevelFailed, { failsNow } from "./LevelFailed";

const duration = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
};

/** Given up: the round being played, that gave nothing (`last` is still the
 *  level before) */
const givenUp = (level: number, score: number): RoundOutcome => ({
  level,
  passed: false,
  repeat: false,
  netUsed: false,
  gameOver: true,
  completionPct: 0,
  points: zeroScore(),
  perfectPrize: false,
  clockSaved: false,
  eraEnd: null,
  roundSeconds: 0,
  seconds: 0,
  gained: 0,
  letterPoints: 0,
  mechanics: 0,
  secondsLeft: 0,
  roundTime: 0,
  goalPoints: 0,
  wordsFound: 0,
  scoreBefore: score,
  scoreAfter: score,
});

export default function ArcadeLost({
  ranking,
  placementNote,
  onPlayAgain,
  onExit,
  waiting = false,
  playAgainBusy = false,
}: {
  ranking: ReactNode;
  placementNote: ReactNode;
  onPlayAgain: () => void;
  onExit: () => void;
  /** A room's phone: the host decides whether to play again */
  waiting?: boolean;
  /** Rooms, host: the new room is being made */
  playAgainBusy?: boolean;
}) {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const run = useArcadeStore((s) => s.run);
  const settled = useArcadeStore((s) => s.last);
  const startedAt = useArcadeStore((s) => s.startedAt);
  // Frozen when the screen opens (the game is over)
  const [endedAt] = useState(() => Date.now());
  const level = useGameStore((s) => s.level);
  const totalPoints = useGameStore((s) => s.totalPoints);
  // (the same all along: LevelFailed and the counting go by it)
  const [last] = useState(() => (settled?.gameOver ? settled : givenUp(level, totalPoints)));
  const perfects = useGameStore((s) => s.numberOfPerfectRounds);
  // Phones: the points and the ranking
  const [tab, setTab] = useState<"summary" | "ranking">("summary");
  // First the last level's points, then the stats
  const [step, setStep] = useState<"points" | "stats">("points");
  const [failing, setFailing] = useState(() => failsNow(last));

  if (step === "points")
    return (
      <>
        {failing && <LevelFailed last={last} onDone={() => setFailing(false)} />}
        <ArcadeLevelScore
          last={last}
          wait={failing}
          lost={(skip) => (
            <div className="arcade-actions">
              <button type="button" className="btn btn--ghost arcade-actions__exit" onClick={onExit}>
                {t("arcade.end.exit")}
              </button>
              <button type="button" className="btn babel-climb-btn" onClick={skip ?? (() => setStep("stats"))} autoFocus data-key-next>
                {t("arcade.end.seeStats")}
              </button>
            </div>
          )}
        />
      </>
    );

  const action = (
    <div className="arcade-actions">
      <button type="button" className="btn arcade-actions__back" onClick={() => setStep("points")} aria-label={t("arcade.end.seePoints")}>
        <Chevron className="arcade-actions__chevron" back width={3.5} />
      </button>
      <button type="button" className="btn btn--ghost arcade-actions__exit" onClick={onExit}>
        {t("arcade.end.exit")}
      </button>
      {waiting ? (
        <WaitingForHost />
      ) : (
        <button type="button" className="btn babel-climb-btn" onClick={onPlayAgain} disabled={playAgainBusy} autoFocus>
          {playAgainBusy ? t("game.creatingNewRoom") : t("common.playAgain")}
        </button>
      )}
    </div>
  );

  const breakdown = <ArcadeScoreBreakdown totals={run.totals} score={totalPoints} footer={placementNote} />;

  return (
    <Shell
      ribbon={t("game.lost")}
      tone="pink"
      action={action}
      pills={false}
      className="arcade-screen--lost"
    >
      {isMobile && (
        <SegmentedTabs
          tabs={[
            { key: "summary", label: t("arcade.end.tabPoints") },
            { key: "ranking", label: t("common.ranking") },
          ]}
          active={tab}
          onChange={setTab}
        />
      )}
      {(!isMobile || tab === "summary") && (
        <div className="stat-grid babel-v4-stats arcade-lost__stats">
          <StatBox accent="pink" label={t("arcade.end.level")} value={level} size="sm" />
          {last.goalPoints > 0 && (
            <StatBox accent="orange" label={t("common.goal")} value={`${last.letterPoints}/${last.goalPoints}`} size="sm" />
          )}
          <StatBox accent="yellow" label={t("arcade.end.score")} value={fmtNum(totalPoints)} size="sm" />
          <StatBox accent="cyan" label={t("arcade.end.duration")} value={duration(endedAt - startedAt)} size="sm" />
          <StatBox accent="green" label={isMobile ? t("arcade.end.perfects") : t("common.perfectRounds")} value={perfects} size="sm" />
        </div>
      )}
      {isMobile ? (
        <>
          {tab === "summary" && <div className="babel-v4-panels arcade-panels arcade-panels--next">{breakdown}</div>}
          <div className="score__container--box dark w100 mobile-ranking" hidden={tab !== "ranking"}>
            {ranking}
          </div>
        </>
      ) : (
        <div className="babel-v4-panels babel-v4-panels--end arcade-panels">
          {breakdown}
          <div className="score__container--box pos-rel arcade-lost__ranking">{ranking}</div>
        </div>
      )}
    </Shell>
  );
}
