import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import SegmentedTabs from "./SegmentedTabs";
import PlayersRanking from "./PlayersRanking";

type RankingView = "total" | "last" | "more";

/**
 * Room ranking for the host that also plays (no main screen): total score
 * or just the last round (shown first), switched with small tabs.
 */
export default function RoomRankingPanel({
  more,
}: {
  /** One more tab, after the two rankings */
  more?: { label: string; content: ReactNode };
}) {
  const { t } = useTranslation();
  const [view, setView] = useState<RankingView>("last");

  return (
    <div className="v-section gap-md w100">
      <SegmentedTabs
        size="sm"
        tabs={[
          { key: "last", label: t("lobby.rankingLastRound") },
          { key: "total", label: t("lobby.rankingTotal") },
          ...(more ? [{ key: "more" as const, label: more.label }] : []),
        ]}
        active={view}
        onChange={setView}
      />
      {more && view === "more" ? (
        more.content
      ) : (
        <PlayersRanking showTitle={false} sortBy={view === "total" ? "score" : "last_round_score"} />
      )}
    </div>
  );
}
