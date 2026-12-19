/**
 * INFINITO arcade: where a game's points came from (letters, levels,
 * challenges and speed, quality and thresholds, perfect prizes, eras) and
 * its score. The end of a game and the history show the same panel.
 */
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

import BabelPanel from "../../atoms/BabelPanel";
import type { RunTotals } from "../../modes/arcade/run";
import { fmtNum } from "./ArcadeParts";

export default function ArcadeScoreBreakdown({
  totals: tt,
  score,
  className = "",
  footer,
}: {
  totals: Partial<RunTotals>;
  score: number;
  className?: string;
  /** Under the score (the game's end: where it landed in the ranking) */
  footer?: ReactNode;
}) {
  const { t } = useTranslation();
  const n = (v: number | undefined) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  const rows: { key: string; label: string; detail?: string; value: number }[] = [
    {
      key: "letters",
      label: t("arcade.end.letters"),
      detail: t("arcade.end.lettersDetail", { n: n(tt.words) }),
      value: n(tt.letters),
    },
    { key: "levels", label: t("arcade.end.levels"), value: n(tt.levels) },
    { key: "speed", label: t("arcade.end.challengesSpeed"), value: n(tt.challenges) + n(tt.speed) },
    { key: "quality", label: t("arcade.end.qualityThresholds"), value: n(tt.quality) + n(tt.thresholds) },
    { key: "perfect", label: t("arcade.end.perfect"), value: n(tt.perfect) },
    { key: "eras", label: t("arcade.end.eras"), value: n(tt.eras) },
  ].filter((r) => r.value > 0);

  return (
    <BabelPanel label={t("arcade.end.breakdown")} className={`babel-score__box arcade-breakdown ${className}`}>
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
        <li className="babel-row babel-score__line babel-row--total arcade-score__line">
          <span className="babel-score__label">{t("arcade.end.score")}</span>
          <b className="babel-score__points">{fmtNum(score)}</b>
        </li>
      </ul>
      {footer && <div className="arcade-breakdown__footer">{footer}</div>}
    </BabelPanel>
  );
}
