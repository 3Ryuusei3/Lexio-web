import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import useGameStore from "../store/useGameStore";
import { useRoomRealtimeStore } from "../realtime/roomRealtime";
import useHostPlays from "../hooks/useHostPlays";
import arrowLeft from "../assets/arrow-left.svg";
import arrowRight from "../assets/arrow-right.svg";
import FitText from "./FitText";

type Player = {
  id: number;
  name: string;
  score: number;
  last_round_score?: number;
  role: "host" | "player";
};

interface PlayersRankingProps {
  title?: string;
  sortBy?: "score" | "last_round_score";
  toggleable?: boolean;
  /** Hide the title row (e.g. when tabs above already name the list) */
  showTitle?: boolean;
}

export default function PlayersRanking({
  title = "RANKING",
  sortBy = "score",
  toggleable = false,
  showTitle = true,
}: PlayersRankingProps) {
  const { t } = useTranslation();
  const { playerName } = useGameStore();
  // Lista de jugadores y presencia mantenidas por roomRealtime
  const players = useRoomRealtimeStore((s) => s.players) as Player[];
  const online = useRoomRealtimeStore((s) => s.online);
  const presenceReady = useRoomRealtimeStore((s) => s.presenceReady);
  const [showLastRound, setShowLastRound] = useState(
    sortBy === "last_round_score",
  );

  const hostPlays = useHostPlays();
  const nonHostPlayers = useMemo(
    // The host only competes in rooms without a main screen
    () => players.filter((p) => hostPlays || p.role !== "host"),
    [players, hostPlays],
  );
  const effectiveKey = toggleable
    ? showLastRound
      ? "last_round_score"
      : "score"
    : sortBy;
  const effectiveTitle = toggleable
    ? showLastRound
      ? t("lobby.rankingLastRound")
      : t("lobby.rankingTotal")
    : title;
  const sorted = useMemo(() => {
    const key = effectiveKey as "score" | "last_round_score";
    return [...nonHostPlayers].sort(
      (a: any, b: any) => (b[key] || 0) - (a[key] || 0),
    );
  }, [nonHostPlayers, effectiveKey]);

  return (
    <div className="v-section gap-sm f-jc-c">
      {showTitle && (
      <div className="h-section f-jc-sb f-ai-c">
        {toggleable && (
          <img
            src={arrowLeft}
            alt="arrow-left"
            width={40}
            height={40}
            onClick={() => setShowLastRound((prev) => !prev)}
          />
        )}
        <div className="pos-rel w100">
          <h2 className="highlight max-w70">{effectiveTitle}</h2>
        </div>
        {toggleable && (
          <img
            src={arrowRight}
            alt="arrow-right"
            width={40}
            height={40}
            onClick={() => setShowLastRound((prev) => !prev)}
          />
        )}
      </div>
      )}
      <div className="v-section gap-2xs">
        {sorted.length > 0 ? (
          sorted.map((player, index) => {
            const value =
              effectiveKey === "last_round_score"
                ? (player.last_round_score ?? 0)
                : (player.score ?? 0);
            const placeClass =
              index === 0
                ? "rank-gold"
                : index === 1
                  ? "rank-silver"
                  : index === 2
                    ? "rank-bronze"
                    : "rank-other";
            const isMe = player.name === playerName;
            return (
              <div
                className={`h-section gap-sm player-row ${isMe ? "player-row--me" : index < 3 ? `player-row--p${index + 1}` : ""}`}
                key={player.id}
              >
                <h5 className={placeClass}>
                  {String(index + 1).padStart(2, "0")}
                </h5>
                <h5 className={isMe ? "tip" : "highlight"}>
                  <FitText>{player.name}</FitText>
                </h5>
                {presenceReady && (
                  <span
                    className={`presence-dot ${online[`${player.role}:${player.id}`] ? "presence-dot--online" : ""}`}
                    title={online[`${player.role}:${player.id}`] ? "Conectado" : "Desconectado"}
                  />
                )}
                <h5 className={isMe ? "tip ml-auto" : "unguessed ml-auto"}>
                  {value}
                </h5>
              </div>
            );
          })
        ) : (
          <h4 className="lost">{t("lobby.noScoresYet")}</h4>
        )}
      </div>
    </div>
  );
}
