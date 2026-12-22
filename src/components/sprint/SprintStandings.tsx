/** VERSUS, live: the main screen all along, and whoever has finished while
 *  the others go on */
import { useTranslation } from "react-i18next";

import BackHomeButton from "../../atoms/BackHomeButton";
import FullscreenButton from "../../atoms/FullscreenButton";
import GameSound from "../../atoms/GameSound";
import useGameStore from "../../store/useGameStore";
import { StandingsTable, useStandings } from "./parts";

export default function SprintStandings({ finished = false }: { finished?: boolean }) {
  const { t } = useTranslation();
  const rows = useStandings();
  // (a phone that came in too late: it plays the next one)
  const late = useGameStore((s) => s.role === "player") && !finished;
  const playing = rows.filter((r) => !r.standing.over).length;
  return (
    <div className="game__container sprint-standings">
      <BackHomeButton className="back-control--corner" />
      <div className="panel-actions">
        <FullscreenButton />
        <GameSound />
      </div>
      <h1 className="screen-ribbon room-mode--sprint">{t("sprint.live")}</h1>
      <StandingsTable rows={rows} live />
      <p className="sprint-standings__note">
        {t(finished ? "sprint.youFinished" : late ? "sprint.nextOne" : "sprint.eachOwnPace")}
        {playing > 0 && ` · ${t("sprint.stillPlaying", { count: playing })}`}
      </p>
    </div>
  );
}
