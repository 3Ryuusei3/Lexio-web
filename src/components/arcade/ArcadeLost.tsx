/**
 * INFINITO arcade's end, two screens: first the points era by era (like an
 * era's end, with the final score) and, under them, the last level's words
 * (asked for by the user: not behind a tab); then the stats like BABEL's: six
 * numbers (the last goal among them), where the points came from and the
 * ranking.
 */
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import BabelPanel from "../../atoms/BabelPanel";
import StatBox from "../../atoms/StatBox";
import PointsWords from "../../atoms/PointsWords";
import SegmentedTabs from "../../atoms/SegmentedTabs";
import useArcadeStore from "../../store/useArcadeStore";
import useGameStore from "../../store/useGameStore";
import useMobileLayout from "../../hooks/useMobileLayout";
import { Shell, WaitingForHost } from "./ArcadeBetween";
import ArcadeMap from "./ArcadeMap";
import { fmtNum } from "./ArcadeParts";
import ArcadeScoreBreakdown from "./ArcadeScoreBreakdown";
import { eraOf } from "../../modes/arcade/eras";
import type { ArcadeRun, RoundOutcome } from "../../modes/arcade/run";
import type Word from "../../types/Word";
import Chevron from "../../atoms/Chevron";
import LevelFailed from "./LevelFailed";

const duration = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
};

export default function ArcadeLost({
  ranking,
  placementNote,
  words,
  onPlayAgain,
  onExit,
  waiting = false,
  playAgainBusy = false,
  myName,
}: {
  ranking: ReactNode;
  placementNote: ReactNode;
  words: Word[];
  onPlayAgain: () => void;
  onExit: () => void;
  /** A room's phone: the host decides whether to play again */
  waiting?: boolean;
  /** Rooms, host: the new room is being made */
  playAgainBusy?: boolean;
  /** Rooms: my words marked in the list */
  myName?: string;
}) {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const run = useArcadeStore((s) => s.run);
  const last = useArcadeStore((s) => s.last);
  const startedAt = useArcadeStore((s) => s.startedAt);
  // Frozen when the screen opens (the game is over)
  const [endedAt] = useState(() => Date.now());
  const level = useGameStore((s) => s.level);
  const totalPoints = useGameStore((s) => s.totalPoints);
  const perfects = useGameStore((s) => s.numberOfPerfectRounds);
  // Phones: the points and the ranking
  const [tab, setTab] = useState<"summary" | "ranking">("summary");
  // First the points era by era, then the stats
  const [step, setStep] = useState<"points" | "stats">("points");

  if (step === "points")
    return (
      <>
        <LevelFailed last={last} />
        <ArcadeFinalPoints run={run} last={last} level={level} words={words} myName={myName} onExit={onExit} onNext={() => setStep("stats")} />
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
          {last && last.goalPoints > 0 && (
            <StatBox accent="orange" label={t("common.goal")} value={`${last.letterPoints}/${last.goalPoints}`} size="sm" />
          )}
          <StatBox accent="yellow" label={t("arcade.end.score")} value={fmtNum(totalPoints)} size="sm" />
          <StatBox accent="cyan" label={t("arcade.end.duration")} value={duration(endedAt - startedAt)} size="sm" />
          <StatBox accent="green" label={isMobile ? t("arcade.end.perfects") : t("common.perfectRounds")} value={perfects} size="sm" />
          <StatBox accent="white" label={t("arcade.statEra")} value={eraOf(level)} size="sm" />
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

/** The game's end, first: every era's points (its levels, its prize), the
 *  final score and the words of the level it ended in */
function ArcadeFinalPoints({
  run,
  last,
  level,
  words,
  myName,
  onExit,
  onNext,
}: {
  run: ArcadeRun;
  last: RoundOutcome | null;
  level: number;
  words: Word[];
  myName?: string;
  onExit: () => void;
  onNext: () => void;
}) {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  // The finished eras, then the one the game ended in (its levels, no prize)
  const current = run.era.rounds;
  const rows = [
    ...run.eras.map((e) => ({ ...e, done: true })),
    ...(current.length
      ? [
          {
            era: eraOf(level),
            levels: current.length,
            rounds: current.reduce((n, x) => n + x.score.total, 0),
            points: 0,
            done: false,
          },
        ]
      : []),
  ];
  const sum = (of: (r: (typeof rows)[number]) => number) => rows.reduce((n, r) => n + of(r), 0);
  const name = (era: number) => t("arcade.era", { era });
  // Computers: the eras on the left; the final score and, under it, the
  // words on the right (all of it in the window)
  const split = !isMobile;
  const finalScore = (
    <ul className="babel-summary__rows arcade-era-prize">
      <li className="babel-row babel-score__line babel-row--total arcade-score__line">
        <span className="babel-score__label">
          <span>
            {t("arcade.end.finalScore")} <small>{t("arcade.end.finalDetail", { count: run.eras.length, level })}</small>
          </span>
        </span>
        <b className="babel-score__points">{fmtNum(run.score)}</b>
      </li>
    </ul>
  );
  const lastWords = words.length > 0 && (
      <div className="babel-v4-words arcade-final__words">
        <PointsWords
          why
          words={words}
          scores={last?.wordScores}
          total={last?.points.letters}
          prefix={t("arcade.colLevel", { level })}
          playerName={myName}
        />
      </div>
    );
  const action = (
    <div className="arcade-actions">
      <button type="button" className="btn btn--ghost arcade-actions__exit" onClick={onExit}>
        {t("arcade.end.exit")}
      </button>
      <button type="button" className="btn babel-climb-btn" onClick={onNext} autoFocus data-key-next>
        {t("arcade.end.seeStats")} ›
      </button>
    </div>
  );
  return (
    <Shell
      ribbon={t("game.lost")}
      tone="pink"
      action={action}
      pills={false}
      map={<ArcadeMap level={level} mark="lost" />}
      className="arcade-screen--lost arcade-screen--final"
    >
      <div className={`arcade-era-score ${split ? "is-split" : ""}`}>
        <BabelPanel tone="yellow" label={t("arcade.end.byEra")} className="arcade-era-breakdown arcade-final">
          <div className="arcade-final__eras">
            <table className={`arcade-era-table arcade-final__table ${rows.length > 8 ? "is-long" : ""}`}>
              <thead>
                <tr>
                  <th scope="col" />
                  <th scope="col">
                    <span>{t("arcade.end.colLevels")}</span>
                  </th>
                  <th scope="col">
                    <span>{t("arcade.end.colPoints")}</span>
                  </th>
                  <th scope="col">
                    <span>{t("arcade.end.colPrize")}</span>
                  </th>
                  <th scope="col" className="is-era">
                    <span>{t("arcade.end.colTotal")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.era} className={r.done ? "" : "is-open"}>
                    <th scope="row">
                      {name(r.era)}
                      {!r.done && <small> {t("arcade.end.unfinished")}</small>}
                    </th>
                    <td>{r.levels}</td>
                    <td>{r.rounds ? `+${fmtNum(r.rounds)}` : "–"}</td>
                    <td>{r.points ? `+${fmtNum(r.points)}` : "–"}</td>
                    <td className="is-era">{fmtNum(r.rounds + r.points)}</td>
                  </tr>
                ))}
                <tr className="is-total">
                  <th scope="row">{t("arcade.end.total")}</th>
                  <td>{sum((r) => r.levels)}</td>
                  <td>{fmtNum(sum((r) => r.rounds))}</td>
                  <td>{fmtNum(sum((r) => r.points))}</td>
                  <td className="is-era">{fmtNum(sum((r) => r.rounds + r.points))}</td>
                </tr>
              </tbody>
            </table>
          </div>
          {!split && finalScore}
        </BabelPanel>
        {split ? (
          <div className="arcade-final__side">
            <div className="points-bar">
              <span>
                {t("arcade.end.finalScore")}
                <small>{t("arcade.end.finalDetail", { count: run.eras.length, level })}</small>
              </span>
              <b>{fmtNum(run.score)}</b>
            </div>
            {lastWords}
          </div>
        ) : (
          lastWords
        )}
      </div>
    </Shell>
  );
}
