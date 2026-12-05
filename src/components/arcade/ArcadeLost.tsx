/**
 * INFINITO arcade's end screen, like BABEL's: the era where the game ended,
 * five numbers, where the points came from, the last words and the ranking.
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
import { Shell } from "./ArcadeBetween";
import { ArcadeEraStrip, fmtNum, fmtRacha } from "./ArcadeParts";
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
}: {
  ranking: ReactNode;
  placementNote: ReactNode;
  words: Word[];
  onPlayAgain: () => void;
  onExit: () => void;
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
  const [tab, setTab] = useState<"summary" | "ranking">("summary");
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

  const action = (
    <div className="arcade-actions">
      <button type="button" className="btn btn--ghost arcade-actions__exit" onClick={onExit}>
        {t("arcade.end.exit")}
      </button>
      <button type="button" className="btn babel-climb-btn" onClick={onPlayAgain} autoFocus>
        {t("common.playAgain")}
      </button>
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
      <WordListDisplay lastLevelWords={words} columns={3} title={t("arcade.end.lastWords", { level })} />
      {placementNote}
    </div>
  );

  return (
    <Shell ribbon={t("game.lost")} tone="pink" action={action} pills={false} className="arcade-screen--lost">
      <ArcadeEraStrip level={level} mark="lost" />
      {isMobile && (
        <SegmentedTabs
          tabs={[
            { key: "summary", label: t("common.summary") },
            { key: "ranking", label: t("common.ranking") },
          ]}
          active={tab}
          onChange={setTab}
        />
      )}
      {(!isMobile || tab === "summary") && (
        <div className="stat-grid babel-v4-stats arcade-lost__stats">
          <StatBox accent="pink" label={t("arcade.end.level")} value={level} size="sm" />
          <StatBox accent="yellow" label={t("arcade.end.score")} value={fmtNum(totalPoints)} size="sm" />
          <StatBox accent="cyan" label={t("arcade.end.duration")} value={duration(endedAt - startedAt)} size="sm" />
          <StatBox accent="green" label={isMobile ? t("arcade.end.perfects") : t("common.perfectRounds")} value={perfects} size="sm" />
          <StatBox accent="orange" label={t("arcade.statMissing")} value={`${missing} ${t("arcade.pts")}`} size="sm" />
        </div>
      )}
      {isMobile ? (
        <>
          {tab === "summary" && (
            <div className="babel-v4-panels arcade-panels arcade-panels--next">
              {breakdown}
              {wordsPanel}
            </div>
          )}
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
