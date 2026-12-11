/**
 * INFINITO arcade's end, two screens: first the points era by era (like an
 * era's end, with the final score), then the stats like BABEL's: five
 * numbers, where the points came from, the last words and the ranking.
 */
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import BabelPanel from "../../atoms/BabelPanel";
import StatBox from "../../atoms/StatBox";
import WordListDisplay from "../../atoms/WordListDisplay";
import SegmentedTabs from "../../atoms/SegmentedTabs";
import useArcadeStore from "../../store/useArcadeStore";
import useGameStore from "../../store/useGameStore";
import useMobileLayout from "../../hooks/useMobileLayout";
import { Shell, WaitingForHost } from "./ArcadeBetween";
import { ArcadeEraStrip, fmtNum, fmtRacha } from "./ArcadeParts";
import { eraOf, isInfiniteEra } from "../../modes/arcade/eras";
import type { ArcadeRun } from "../../modes/arcade/run";
import type Word from "../../types/Word";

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
  // Phones: the points, the last game (its era and rules, its words) and
  // the ranking
  const [tab, setTab] = useState<"summary" | "last" | "ranking">("summary");
  // First the points era by era, then the stats
  const [step, setStep] = useState<"points" | "stats">("points");
  const tt = run.totals;
  const missing = last ? Math.max(0, last.goalPoints - last.letterPoints) : 0;

  const rows: { key: string; label: string; detail?: string; value: number; kind?: string }[] = [
    { key: "letters", label: t("arcade.end.letters"), detail: t("arcade.end.lettersDetail", { n: tt.words }), value: tt.letters },
    { key: "levels", label: t("arcade.end.levels"), value: tt.levels },
    { key: "speed", label: t("arcade.end.challengesSpeed"), value: tt.challenges + tt.speed },
    { key: "quality", label: t("arcade.end.qualityThresholds"), value: tt.quality + tt.thresholds },
    { key: "eras", label: t("arcade.end.eras"), value: tt.eras },
  ].filter((r) => r.value > 0);
  const subtotal = totalPoints - tt.racha;

  if (step === "points")
    return <ArcadeFinalPoints run={run} level={level} onExit={onExit} onNext={() => setStep("stats")} />;

  const action = (
    <div className="arcade-actions">
      <button type="button" className="btn arcade-actions__back" onClick={() => setStep("points")} aria-label={t("arcade.end.seePoints")}>
        <svg className="arcade-actions__chevron" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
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

  const breakdown = (
    <BabelPanel label={t("arcade.end.breakdown")} className="babel-score__box arcade-breakdown">
      <ul className="babel-summary__rows">
        {rows.map((r) => (
          <li key={r.key} className="babel-row babel-score__line babel-row--line arcade-score__line">
            <span className="babel-score__label">
              <span>
                {r.label} {r.detail && <small>{r.detail}</small>}
              </span>
            </span>
            <b className="babel-score__points">+{fmtNum(r.value)}</b>
          </li>
        ))}
        <li className="babel-row babel-score__line babel-row--sub arcade-score__line">
          <span className="babel-score__label">{t("arcade.subtotal")}</span>
          <b className="babel-score__points">{fmtNum(subtotal)}</b>
        </li>
        {tt.racha > 0 && (
          <li className="babel-row babel-score__line babel-row--mult arcade-score__line">
            <span className="babel-score__label">
              <span>
                {t("arcade.end.rachas")} <small>{t("arcade.end.rachasDetail", { n: run.bestStreak, x: fmtRacha(run.bestRacha) })}</small>
              </span>
            </span>
            <b className="babel-score__points">+{fmtNum(tt.racha)}</b>
          </li>
        )}
        <li className="babel-row babel-score__line babel-row--total arcade-score__line">
          <span className="babel-score__label">{t("arcade.end.score")}</span>
          <b className="babel-score__points">{fmtNum(totalPoints)}</b>
        </li>
      </ul>
    </BabelPanel>
  );

  const wordsPanel = (
    <div className="babel-v4-words arcade-lost__words">
      <WordListDisplay lastLevelWords={words} columns={3} title={t("arcade.end.lastWords", { level })} playerName={myName} />
      {placementNote}
    </div>
  );

  return (
    <Shell ribbon={t("game.lost")} tone="pink" action={action} pills={false} className="arcade-screen--lost">
      {isMobile && (
        <SegmentedTabs
          tabs={[
            { key: "summary", label: t("arcade.end.tabPoints") },
            { key: "last", label: t("arcade.end.tabLast") },
            { key: "ranking", label: t("common.ranking") },
          ]}
          active={tab}
          onChange={setTab}
        />
      )}
      {(!isMobile || tab === "last") && <ArcadeEraStrip level={level} mark="lost" />}
      {(!isMobile || tab === "summary") && (
        <div className="stat-grid babel-v4-stats arcade-lost__stats">
          <StatBox accent="pink" label={t("arcade.end.level")} value={level} size="sm" />
          <StatBox accent="yellow" label={t("arcade.end.score")} value={fmtNum(totalPoints)} size="sm" />
          <StatBox accent="cyan" label={t("arcade.end.duration")} value={duration(endedAt - startedAt)} size="sm" />
          <StatBox accent="green" label={isMobile ? t("arcade.end.perfects") : t("common.perfectRounds")} value={perfects} size="sm" />
          <StatBox accent="orange" label={t("arcade.statMissing")} value={`${missing} ${t("arcade.pts")}`} size="sm" />
          <StatBox accent="white" label={t("arcade.statEra")} value={isInfiniteEra(eraOf(level)) ? `${eraOf(level)} ∞` : eraOf(level)} size="sm" />
        </div>
      )}
      {isMobile ? (
        <>
          {tab === "summary" && <div className="babel-v4-panels arcade-panels arcade-panels--next">{breakdown}</div>}
          {tab === "last" && <div className="babel-v4-panels arcade-panels arcade-panels--next">{wordsPanel}</div>}
          <div className="score__container--box dark w100 mobile-ranking" hidden={tab !== "ranking"}>
            {ranking}
          </div>
        </>
      ) : (
        <div className="babel-v4-panels babel-v4-panels--end arcade-panels">
          {breakdown}
          {wordsPanel}
          <div className="score__container--box pos-rel arcade-lost__ranking">{ranking}</div>
        </div>
      )}
    </Shell>
  );
}

/** The game's end, first: every era's points (its levels, its prize) and
 *  the final score */
function ArcadeFinalPoints({
  run,
  level,
  onExit,
  onNext,
}: {
  run: ArcadeRun;
  level: number;
  onExit: () => void;
  onNext: () => void;
}) {
  const { t } = useTranslation();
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
  const name = (era: number) => `${t("arcade.era", { era })}${isInfiniteEra(era) ? " ∞" : ""}`;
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
    <Shell ribbon={t("game.lost")} tone="pink" action={action} pills={false} className="arcade-screen--lost arcade-screen--final">
      <ArcadeEraStrip level={level} mark="lost" head={false} />
      <div className="arcade-era-score">
        <BabelPanel tone="yellow" label={t("arcade.end.byEra")} className="arcade-era-breakdown arcade-final">
          <table className="arcade-era-table arcade-final__table">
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
          <ul className="babel-summary__rows arcade-era-prize">
            <li className="babel-row babel-score__line babel-row--total arcade-score__line">
              <span className="babel-score__label">
                <span>
                  {t("arcade.end.finalScore")} <small>{t("arcade.end.finalDetail", { n: run.eras.length, level })}</small>
                </span>
              </span>
              <b className="babel-score__points">{fmtNum(run.score)}</b>
            </li>
          </ul>
        </BabelPanel>
      </div>
    </Shell>
  );
}
