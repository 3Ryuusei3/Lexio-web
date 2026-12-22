/**
 * INFINITO arcade, an era's end: what it gave, in one table. A column per
 * level and the era's sum; a row per group of points, the era's own prize
 * and the total (the rows: ArcadeScoreRows, the same as in a level's). From
 * era 2 on, the game's score too (in era 1 it's that same total).
 */
import { useTranslation } from "react-i18next";

import BabelPanel from "../../atoms/BabelPanel";
import useMobileLayout from "../../hooks/useMobileLayout";
import { isThreshold } from "../../modes/arcade/eras";
import type { EraEnd } from "../../modes/arcade/run";
import { ERA_POINTS, SCORE_GROUPS, groupPoints, type RoundScore, type ScoreGroup } from "../../modes/arcade/scoring";
import { fmtNum } from "./ArcadeParts";
import ArcadeScoreRows, { type ScoreRow } from "./ArcadeScoreRows";

const signed = (n: number) => (n === 0 ? "–" : `+${fmtNum(n)}`);

export default function ArcadeEraBreakdown({ end, score }: { end: EraEnd; score: number }) {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const withScore = end.era > 1;
  // A level played again (a life spent, the RED) scores nothing: not a
  // column, a note
  const rounds = end.rounds.filter((x) => x.passed);
  const repeated = end.rounds.filter((x) => !x.passed);
  const sum = (of: (s: RoundScore) => number) => rounds.reduce((n, x) => n + of(x.score), 0);

  // (one part alone would say the same as its row)
  const factsOf = (g: ScoreGroup) => {
    const parts = g.parts.map((x) => ({ key: x.key, value: sum(x.of) })).filter((x) => x.value !== 0);
    return parts.length > 1
      ? parts.map((x) => ({ label: t(`arcade.eraTable.parts.${x.key}`), value: signed(x.value) }))
      : [];
  };

  const rows: ScoreRow[] = [
    ...SCORE_GROUPS.filter((g) => sum((s) => groupPoints(g, s)) !== 0).map((g) => ({
      key: g.key,
      cells: [...rounds.map((x) => signed(groupPoints(g, x.score))), signed(sum((s) => groupPoints(g, s)))],
      facts: factsOf(g),
    })),
    {
      key: "era",
      cells: [...rounds.map(() => ""), signed(end.points)],
      facts: [{ label: t("arcade.era", { era: end.era }), value: `× ${ERA_POINTS}` }],
    },
  ];

  const note = repeated.length > 0 && (
    <p className="arcade-era-table__note">
      {repeated
        .map((x) =>
          t("arcade.eraRepeatedNote", {
            level: x.level,
            why: x.net ? t("arcade.eraRoundNet") : t("arcade.eraRoundLife"),
          }),
        )
        .join(" · ")}
    </p>
  );

  return (
    <BabelPanel tone="yellow" label={t("arcade.eraBreakdown", { era: end.era })} className="arcade-era-breakdown">
      <table className={`arcade-era-table arcade-era-table--open ${withScore ? "arcade-era-table--score" : ""}`}>
        <thead>
          <tr>
            <th scope="col">
              {/* (desktop: over the hint, it takes no height of its own) */}
              {!isMobile && note}
              <small>{t("arcade.eraTable.hint")}</small>
            </th>
            {rounds.map((x, i) => (
              <th key={`${x.level}-${i}`} scope="col" className={isThreshold(x.level) ? "is-threshold" : ""}>
                <span>
                  {t("arcade.colLevel", { level: x.level })}
                  {isThreshold(x.level) && " ★"}
                </span>
                <small>{x.isPerfect ? t("arcade.eraRoundPerfect") : `${x.completionPct} %`}</small>
              </th>
            ))}
            <th scope="col" className="is-era">
              <span>{t("arcade.colEra")}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <ArcadeScoreRows rows={rows} eraColumn />
          {/* Desktop: the room left, always over the total. A row opens into
              it, so neither the total nor the rows' height ever change */}
          {!isMobile && (
            <tr className="arcade-era-row__room" aria-hidden="true">
              <td colSpan={rounds.length + 1} />
              <td className="is-era" />
            </tr>
          )}
          <tr className="is-total">
            <th scope="row">{t("arcade.colTotal")}</th>
            {rounds.map((x, i) => (
              <td key={i}>{fmtNum(x.score.total)}</td>
            ))}
            <td className="is-era">{fmtNum(sum((s) => s.total) + end.points)}</td>
          </tr>
          {withScore && (
            <tr className="is-score">
              <th scope="row" colSpan={rounds.length}>
                {t("arcade.run")}
              </th>
              <td colSpan={2}>{fmtNum(score)}</td>
            </tr>
          )}
        </tbody>
      </table>
      {isMobile && note}
    </BabelPanel>
  );
}
