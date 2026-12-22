import { useTranslation } from "react-i18next";

import userIcon from "./../assets/user.svg";
import usersIcon from "./../assets/users.svg";
import userPlusIcon from "./../assets/user-plus.svg";

import Difficulty from "../types/Difficulty";
import { useOnline } from "../utils/online";

/** single: play alone · multi: create a room (host) · join: enter a room code */
export type StartMode = "single" | "multi" | "join";

interface PlayersSelectorProps {
  mode: StartMode;
  onModeChange: (mode: StartMode) => void;
  enableMulti?: boolean;
  /** "Solo" as a tab (FIESTA has rooms only: crear / unirse) */
  enableSingle?: boolean;
  /** "Unirse" as a tab (the home has its own button for it) */
  enableJoin?: boolean;
  onDifficultyChange: (difficulty: Difficulty) => void;
  /** Phones, CLÁSICO: its ranking as one more option (on the right) */
  ranking?: { active: boolean; onSelect: () => void };
  /** Desktop, INFINITO's menu: CLÁSICO as one more tab (what it is, and
   *  the way to it) */
  classic?: { active: boolean; onSelect: () => void; symbol: React.ReactNode };
}

// A podium, drawn like the other icons (a mask in the text colour)
const PODIUM_ICON = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M9 6h6v15H9zM2 11h6v10H2zM16 14h6v7h-6z"/></svg>',
)}`;

export default function PlayersSelector({
  mode,
  onModeChange,
  enableMulti = true,
  enableSingle = true,
  enableJoin = true,
  onDifficultyChange,
  ranking,
  classic,
}: PlayersSelectorProps) {
  const { t } = useTranslation();
  // No connection: no rooms (made or joined)
  const online = useOnline();
  const offlineTitle = online ? undefined : t("offline.roomsNeedConnection");

  // (the ranking shown: none of the ways to play is selected)
  const on = (m: StartMode) => mode === m && !ranking?.active && !classic?.active;
  const select = (next: StartMode) => {
    onModeChange(next);
    // Rooms can't use the daily challenge
    if (next === "multi") onDifficultyChange("easy");
  };

  // Icons drawn with the text color (mask), so they match the label:
  // yellow when not selected, dark on the selected (yellow) option
  const icon = (src: string) => (
    <span
      className="players-selector__icon"
      // Quoted: small SVGs are inlined by Vite as data URLs with quotes and
      // spaces, which are invalid inside an unquoted url()
      style={{ "--icon": `url("${src}")` } as React.CSSProperties}
      aria-hidden="true"
    />
  );

  return (
    <div className="h-section gap-xs f-jc-c pos-rel w-fit mx-auto players-selector">
      {enableSingle && (
        <button
          type="button"
          className={`btn ${on("single") ? "selected" : ""} btn--xs`}
          onClick={() => select("single")}
        >
          {icon(userIcon)}
          <span className="players-selector__label">{t("players.single")}</span>
        </button>
      )}
      {enableMulti && (
        <>
          <button
            type="button"
            className={`btn ${on("multi") ? "selected" : ""} btn--xs`}
            onClick={() => select("multi")}
            disabled={!online}
            title={offlineTitle}
          >
            {icon(usersIcon)}
            <span className="players-selector__label">
              {t("players.createRoom")}
            </span>
          </button>
          {enableJoin && (
            <button
              type="button"
              className={`btn ${on("join") ? "selected" : ""} btn--xs`}
              onClick={() => select("join")}
              disabled={!online}
              title={offlineTitle}
            >
              {icon(userPlusIcon)}
              <span className="players-selector__label">{t("players.join")}</span>
            </button>
          )}
        </>
      )}
      {classic && (
        <button
          type="button"
          className={`btn ${classic.active ? "selected" : ""} btn--xs players-selector__classic`}
          onClick={classic.onSelect}
        >
          <span className="players-selector__symbol" aria-hidden="true">
            {classic.symbol}
          </span>
          <span className="players-selector__label">{t("arcade.classic")}</span>
        </button>
      )}
      {ranking && (
        <button
          type="button"
          className={`btn ${ranking.active ? "selected" : ""} btn--xs`}
          onClick={ranking.onSelect}
        >
          {icon(PODIUM_ICON)}
          <span className="players-selector__label">{t("common.ranking")}</span>
        </button>
      )}
    </div>
  );
}
