import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { getClanStats, getMyStats, type Stats } from "../services/stats";
import BabelPanel from "./BabelPanel";

/**
 * Stats of the account (no clanId) or of a clan: games, wins, best place in
 * a ranking (and which one) and highest level. Hidden while the server
 * doesn't have them (not migrated yet, offline).
 */
export default function StatsPanel({ clanId }: { clanId?: string }) {
  const { t } = useTranslation();
  const [stats, setStats] = useState<Stats | null | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    setStats(undefined);
    (clanId ? getClanStats(clanId) : getMyStats()).then((s) => {
      if (alive) setStats(s);
    });
    return () => {
      alive = false;
    };
  }, [clanId]);

  if (stats === null) return null;
  const dash = "–";
  const rank = stats?.best_rank;
  const rankWhere = rank
    ? rank.mode === "daily"
      ? t("modes.daily")
      : `${t(`modes.${rank.mode}`)} · ${t(`difficulties.${rank.difficulty}`)}`
    : "";
  const cells = [
    { key: "games", label: t("stats.games"), value: stats ? stats.games : dash },
    { key: "wins", label: t("stats.wins"), value: stats ? stats.wins : dash },
    {
      key: "rank",
      label: t("stats.bestRank"),
      value: rank ? `#${rank.rank}` : dash,
      sub: rankWhere,
    },
    {
      key: "level",
      label: t("stats.bestLevel"),
      value: stats?.best_level ?? dash,
      sub: stats?.best_floor ? t("stats.babelFloor", { floor: stats.best_floor }) : "",
    },
  ];

  return (
    <BabelPanel
      label={clanId ? t("stats.clanTitle") : t("stats.title")}
      className="access-modal__panel stats-panel"
    >
      <dl className="babel-next-panel__grid stats-panel__grid">
        {cells.map((c) => (
          <div key={c.key} className={`babel-next-panel__cell is-${c.key}`}>
            <dt>{c.label}</dt>
            <dd>{c.value}</dd>
            {c.sub ? <small className="stats-panel__sub">{c.sub}</small> : null}
          </div>
        ))}
      </dl>
    </BabelPanel>
  );
}
