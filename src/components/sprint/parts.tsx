/** SPRINT's small pieces: a player's tile, the live standings, the podium */
import { useTranslation } from "react-i18next";

import FitText from "../../atoms/FitText";
import UserIcon from "../../atoms/UserIcon";
import { useUserIcon } from "../../store/useUserIcons";
import useSprintStore, { type SprintPlayer, type Standing } from "../../store/useSprintStore";
import useGameStore from "../../store/useGameStore";

/** Player colours: the app's accents, in order of arrival */
const COLORS = [
  "var(--clr-accent-primary)",
  "var(--clr-win)",
  "var(--clr-babel)",
  "var(--clr-still)",
  "var(--clr-mirrored)",
  "var(--clr-lose-dim)",
  "var(--clr-tip)",
  "var(--clr-cream)",
];

export const fmt = (n: number, language: string) => n.toLocaleString(language === "en" ? "en-US" : "es-ES");

export function SprintTile({ player }: { player: SprintPlayer }) {
  const players = useSprintStore((s) => s.players);
  const icon = useUserIcon(player.userId);
  if (icon)
    return (
      <span className="player-tile player-tile--sm fiesta-ptile--icon" aria-hidden="true">
        <UserIcon icon={icon.icon} color={icon.color} ink={icon.ink} size="sm" />
      </span>
    );
  const at = Math.max(0, players.findIndex((p) => p.id === player.id));
  return (
    <span
      className="player-tile player-tile--sm"
      style={{ background: COLORS[at % COLORS.length] }}
      aria-hidden="true"
    >
      {player.name.charAt(0)}
    </span>
  );
}

export interface Placed {
  player: SprintPlayer;
  standing: Standing;
  place: number;
}

/** VERSUS: everyone in order (ties share the place) */
export function useStandings(): Placed[] {
  const players = useSprintStore((s) => s.players);
  const standings = useSprintStore((s) => s.standings);
  const of = (id: number): Standing => standings[id] ?? { id, score: 0, level: 1, words: 0, over: false };
  return players
    .map((player) => ({ player, standing: of(player.id) }))
    .sort((a, b) => b.standing.score - a.standing.score)
    .map((x, _, all) => ({
      ...x,
      place: 1 + all.filter((o) => o.standing.score > x.standing.score).length,
    }));
}

/** Place, name, level and points of each one */
export function StandingsTable({ rows, live = false }: { rows: Placed[]; live?: boolean }) {
  const { t, i18n } = useTranslation();
  const me = useGameStore((s) => s.playerId);
  return (
    <ol className="sprint-table">
      {rows.map(({ player, standing, place }) => (
        <li
          key={player.id}
          className={`player-row ${place <= 3 ? `player-row--p${place}` : ""} ${player.id === me ? "is-me player-row--own" : ""}`}
        >
          <h5>{t("sprint.place", { n: place })}</h5>
          <SprintTile player={player} />
          <h5 className="sprint-table__name">
            <FitText>{player.name}</FitText>
          </h5>
          <span className="sprint-table__level">
            {live && standing.over ? t("sprint.finished") : t("sprint.level", { n: standing.level })}
          </span>
          <h5 className="sprint-table__points">{fmt(standing.score, i18n.language)}</h5>
        </li>
      ))}
    </ol>
  );
}

/** 2.º, 1.º and 3.º on their blocks */
export function SprintPodium({ rows }: { rows: Placed[] }) {
  const { i18n } = useTranslation();
  return (
    <div className="fiesta-podium__blocks sprint-podium">
      {[rows[1], rows[0], rows[2]].map((r, i) =>
        r ? (
          <div key={r.player.id} className={`fiesta-podium__col fiesta-podium__col--${Math.min(3, r.place)}`}>
            <SprintTile player={r.player} />
            <h5>
              <FitText>{r.player.name}</FitText>
            </h5>
            <span className="btn btn--deco btn--xs">{fmt(r.standing.score, i18n.language)}</span>
            <div className="fiesta-podium__block">{r.place}</div>
          </div>
        ) : (
          <div key={`none-${i}`} className="fiesta-podium__col" />
        ),
      )}
    </div>
  );
}
