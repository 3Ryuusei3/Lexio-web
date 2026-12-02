import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  getClanStats,
  getMyStats,
  type Stats,
  type StatsMode,
} from "../services/stats";
import BabelPanel from "./BabelPanel";

const RANK_MODES: StatsMode[] = ["infinite", "babel", "daily"];
const LEVEL_MODES: StatsMode[] = ["infinite", "babel"];

/**
 * Stats of the account (no clanId) or of a clan: games, days played, and
 * per mode (arrows on the box) the best place in its ranking and the highest
 * level / floor. Hidden while the server doesn't have them.
 */
export default function StatsPanel({ clanId }: { clanId?: string }) {
  const { t } = useTranslation();
  const [stats, setStats] = useState<Stats | null | undefined>(undefined);
  const [rankMode, setRankMode] = useState<StatsMode>("infinite");
  const [levelMode, setLevelMode] = useState<StatsMode>("infinite");

  useEffect(() => {
    let alive = true;
    setStats(undefined);
    (clanId ? getClanStats(clanId) : getMyStats()).then((s) => {
      if (!alive) return;
      setStats(s);
      if (!s) return;
      // Each box opens on the mode where it's best
      const ranked = RANK_MODES.filter((m) => s.modes[m]?.rank != null).sort(
        (a, b) => (s.modes[a]?.rank ?? 1e9) - (s.modes[b]?.rank ?? 1e9),
      );
      if (ranked[0]) setRankMode(ranked[0]);
      setLevelMode(
        s.modes.infinite?.level != null || s.modes.babel?.level == null
          ? "infinite"
          : "babel",
      );
    });
    return () => {
      alive = false;
    };
  }, [clanId]);

  if (stats === null) return null;
  const dash = "–";

  const rank = stats?.modes[rankMode];
  // The mode, and under it the difficulty (always two lines' room: switching
  // never changes the box's height)
  const rankDifficulty =
    rank?.rank && rankMode !== "daily" && rank.difficulty
      ? t(`difficulties.${rank.difficulty}`)
      : null;
  const level = stats?.modes[levelMode]?.level;

  const cycle = (list: StatsMode[], current: StatsMode, step: number) =>
    list[(list.indexOf(current) + step + list.length) % list.length];

  const arrows = (
    list: StatsMode[],
    current: StatsMode,
    set: (m: StatsMode) => void,
  ) => (
    <>
      <button
        type="button"
        className="stats-arrow stats-arrow--prev"
        aria-label={t("stats.prevMode")}
        onClick={() => set(cycle(list, current, -1))}
      >
        ‹
      </button>
      <button
        type="button"
        className="stats-arrow stats-arrow--next"
        aria-label={t("stats.nextMode")}
        onClick={() => set(cycle(list, current, 1))}
      >
        ›
      </button>
    </>
  );

  return (
    <BabelPanel
      label={clanId ? t("stats.clanTitle") : t("stats.title")}
      className="access-modal__panel stats-panel"
    >
      <dl className="babel-next-panel__grid stats-panel__grid">
        <div className="babel-next-panel__cell is-games">
          <dt>{t("stats.games")}</dt>
          <dd>{stats ? stats.games : dash}</dd>
        </div>
        <div className="babel-next-panel__cell is-days">
          <dt>{t("stats.days")}</dt>
          <dd>{stats ? stats.days : dash}</dd>
        </div>
        <div
          className={`babel-next-panel__cell is-rank is-switch mode-tone--${rankMode}`}
        >
          <dt>{t("stats.bestRank")}</dt>
          <dd>{rank?.rank ? `#${rank.rank}` : dash}</dd>
          <small className="stats-panel__sub">
            <span>{t(`modes.${rankMode}`)}</span>
            {rankDifficulty && <span>{rankDifficulty}</span>}
          </small>
          {arrows(RANK_MODES, rankMode, setRankMode)}
        </div>
        <div
          className={`babel-next-panel__cell is-level is-switch mode-tone--${levelMode}`}
        >
          <dt>
            {levelMode === "babel"
              ? t("stats.bestFloor")
              : t("stats.bestLevel")}
          </dt>
          <dd>{level ?? dash}</dd>
          <small className="stats-panel__sub">
            <span>{t(`modes.${levelMode}`)}</span>
          </small>
          {arrows(LEVEL_MODES, levelMode, setLevelMode)}
        </div>
      </dl>
    </BabelPanel>
  );
}
