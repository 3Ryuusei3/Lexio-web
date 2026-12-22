/** SPRINT: its game, its live standings and its end (GamePage puts it up
 *  instead of the usual game, lobby and end screens) */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import BackHomeButton from "../../atoms/BackHomeButton";
import useGameStore from "../../store/useGameStore";
import useSprintStore from "../../store/useSprintStore";
import { END_SIGN_MS } from "../../modes/sprint/controller";
import SprintEnd from "./SprintEnd";
import SprintGame from "./SprintGame";
import SprintStandings from "./SprintStandings";

export default function SprintScreen() {
  const { t } = useTranslation();
  const screen = useGameStore((s) => s.mode);
  const multi = useGameStore((s) => s.players === "multi");
  const playerId = useGameStore((s) => s.playerId);
  const { kind, status, lane, players } = useSprintStore();
  const plays = !multi || players.some((p) => p.id === playerId);

  // VERSUS: my end's sign first, then the others'
  const over = kind === "versus" && lane?.phase === "over";
  const [watching, setWatching] = useState(false);
  useEffect(() => {
    if (!over) {
      setWatching(false);
      return;
    }
    const id = setTimeout(() => setWatching(true), END_SIGN_MS);
    return () => clearTimeout(id);
  }, [over]);

  if (screen !== "game") return <SprintEnd />;
  if (kind === "versus" && status !== "idle" && (!plays || watching)) return <SprintStandings finished={watching} />;
  if (lane) return <SprintGame lane={lane} canWrite={plays} />;
  return (
    <div className="game__container game__container--loading">
      <BackHomeButton className="back-control--corner" />
      <h2 className="highlight">{t("sprint.preparing")}</h2>
    </div>
  );
}
