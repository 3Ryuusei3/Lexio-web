import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import { UserMark } from "./UserIcon";
import FitText from "./FitText";
import KickButton from "./KickButton";
import useGameStore from "../store/useGameStore";
import { useRoomRealtimeStore } from "../realtime/roomRealtime";
import useHostPlays from "../hooks/useHostPlays";
import useRoomCaptain from "../hooks/useRoomCaptain";

/** The room's players (without a main screen the host is one more) */
export function useListedPlayers() {
  const players = useRoomRealtimeStore((s) => s.players);
  const hostPlays = useHostPlays();
  return useMemo(() => (hostPlays ? players : players.filter((p) => p.role !== "host")), [hostPlays, players]);
}

/** Who leads: lit; the others', to give it to them: only its outline */
const Crown = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z" />
  </svg>
);

/**
 * Who is in the room: online or not, who leads it (the crown) and the
 * button to give that to someone else. In the waiting room (`kick`: the host
 * can take someone out; no points yet, all at 0) and, once the game is on, in the room's window (RoomCodeButton) and in BABEL's players.
 */
export default function RoomPlayersList({ kick = false }: { kick?: boolean }) {
  const { t } = useTranslation();
  const listed = useListedPlayers();
  const playerId = useGameStore((s) => s.playerId);
  const isHost = useGameStore((s) => s.role === "host");
  const online = useRoomRealtimeStore((s) => s.online);
  const presenceReady = useRoomRealtimeStore((s) => s.presenceReady);
  const { mode, captainId, canChange, change } = useRoomCaptain();
  const lead = t(mode === "babel" ? "babel.room.captain" : "room.host");
  const makeLead = t(mode === "babel" ? "babel.room.makeCaptain" : "room.makeHost");
  // (BABEL and FIESTA keep their points somewhere else)
  const scores = !kick && mode !== "babel" && mode !== "fiesta";

  // (the waiting room says itself that someone has to come in)
  if (listed.length === 0 && kick) return null;
  if (listed.length === 0) return <h3 className="lost txt-center">{t("room.noPlayers")}</h3>;
  return (
    <div className="v-section gap-xs room-players__rows">
      {listed.map((player, index) => {
        const isOnline = !!online[`${player.role}:${player.id}`];
        return (
          <div
            className={`h-section gap-sm f-ai-c player-row ${player.id === playerId ? "player-row--me" : ""}`}
            key={player.id}
          >
            <h3 className="won">{String(index + 1).padStart(2, "0")}</h3>
            <h3 className={player.id === playerId ? "won" : "highlight"}>
              <FitText className="room-players__name">{player.name}</FitText>
              {player.verified && <UserMark userId={player.user_id} name={player.name} />}
            </h3>
            {presenceReady && (
              <span
                className={`presence-dot ${isOnline ? "presence-dot--online" : ""}`}
                title={t(isOnline ? "room.online" : "room.offline")}
              />
            )}
            {scores && <h3 className="unguessed ml-auto">{player.score}</h3>}
            {mode && player.id === captainId ? (
              <span className={`captain-badge ${scores ? "" : "ml-auto"}`} role="img" aria-label={lead} title={lead}>
                <Crown />
              </span>
            ) : mode && canChange ? (
              <button
                type="button"
                className={`captain-make ${scores ? "" : "ml-auto"}`}
                onClick={() => change(player.id)}
                aria-label={`${makeLead}: ${player.name}`}
                title={makeLead}
              >
                <Crown />
              </button>
            ) : null}
            {kick && isHost && player.role === "player" && <KickButton playerId={player.id} name={player.name} />}
          </div>
        );
      })}
    </div>
  );
}
