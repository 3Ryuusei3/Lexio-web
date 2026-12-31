import { useState } from "react";
import { useTranslation } from "react-i18next";

import RoomRankingPanel from "./RoomRankingPanel";
import { useRoomRealtimeStore } from "../realtime/roomRealtime";
import useMobileLayout from "../hooks/useMobileLayout";
import useHostPlays from "../hooks/useHostPlays";
import useRoomCaptain from "../hooks/useRoomCaptain";
import RoomPlayersList from "./RoomPlayersList";
import Drawer from "./Drawer";
import Modal from "./Modal";

/**
 * BABEL room, between floors: the players and their points (last round or
 * the total), in a window; the captain and the main screen can also make
 * someone else captain there. Next to the screen's main button.
 */
export default function BabelPlayersButton() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  // The main screen (a host that doesn't play) isn't a player
  const hostPlays = useHostPlays();
  const count = useRoomRealtimeStore(
    (s) => s.players.filter((p) => hostPlays || p.role !== "host").length,
  );
  // Phones: the group icon with the count as a tag, so the row of buttons
  // keeps one line of text
  const compact = useMobileLayout();
  const label = t("babel.room.players", { n: count });
  const { canChange } = useRoomCaptain();
  const ranking = (
    <RoomRankingPanel
      more={
        canChange
          ? {
              label: t("babel.room.captain"),
              content: (
                <div className="room-players">
                  <RoomPlayersList />
                  <p className="captain-note">★ {t("babel.room.changeNote")}</p>
                </div>
              ),
            }
          : undefined
      }
    />
  );
  return (
    <>
      <button
        type="button"
        className={`btn btn--ghost babel-players-btn ${compact ? "babel-players-btn--icon" : ""}`}
        onClick={() => setOpen(true)}
        aria-label={label}
        title={label}
      >
        {compact ? (
          <>
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="9" cy="8" r="3.5" />
              <path d="M2.5 20c0-3.6 2.9-6.5 6.5-6.5s6.5 2.9 6.5 6.5" />
              <path d="M16 4.8a3.5 3.5 0 0 1 0 6.4M18 13.8c2.1.8 3.5 2.9 3.5 5.2" />
            </svg>
            <span className="babel-count" aria-hidden="true">
              {count}
            </span>
          </>
        ) : (
          label
        )}
      </button>
      {open &&
        (compact ? (
          <Drawer className="babel-players-modal" title={label} onClose={() => setOpen(false)}>
            {ranking}
          </Drawer>
        ) : (
          <Modal className="babel-players-modal" label={label} onClose={() => setOpen(false)}>
            <h2 className="won">{label}</h2>
            {ranking}
          </Modal>
        ))}
    </>
  );
}
