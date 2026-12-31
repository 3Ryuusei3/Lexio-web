import { Suspense, useState } from "react";
import { useTranslation } from "react-i18next";

import { RoomInvitePanel } from "../lazyScreens";
import { useRoomRealtimeStore } from "../realtime/roomRealtime";
import { isOpenRoomState } from "../services/multiplayer";
import useGameStore from "../store/useGameStore";
import RoomPlayersList, { useListedPlayers } from "./RoomPlayersList";
import useMobileLayout from "../hooks/useMobileLayout";
import useRoomCaptain from "../hooks/useRoomCaptain";
import Drawer from "./Drawer";
import Modal from "./Modal";

/** The room can still be joined, and this device is in it */
export function useRoomJoinable(): boolean {
  const inRoom = useGameStore((s) => s.players === "multi" && !!s.role && !!s.roomId);
  const open = useRoomRealtimeStore((s) => isOpenRoomState(s.room?.state));
  return inRoom && open;
}

/**
 * Once a room's game is on: its window, with the QR and code (for whoever
 * comes late or has to come back in) and its players: who is connected,
 * who leads and giving it to someone else. An icon in the header of the screens between
 * levels, never during one, and never left of "¿falta algo?"; `label`: a
 * whole button (a phone's menu in FIESTA).
 */
export default function RoomCodeButton({ label = false }: { label?: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const code = useGameStore((s) => s.roomCode);
  const joinable = useRoomJoinable();
  const isMobile = useMobileLayout();
  const count = useListedPlayers().length;
  const { mode, canChange } = useRoomCaptain();
  if (!joinable) return null;
  const text = t("room.showCode");
  const title = t("room.roomTitle", { code });
  const body = (
    <div className="room-lobby__split">
      <Suspense fallback={null}>
        <RoomInvitePanel />
      </Suspense>
      <div className="score__container--box dark room-players">
        <h2 className="highlight room-players__title">
          {t("room.players")} ({count})
        </h2>
        <RoomPlayersList />
        {mode === "babel" && canChange && <p className="captain-note">★ {t("babel.room.changeNote")}</p>}
      </div>
    </div>
  );
  return (
    <>
      <button
        type="button"
        className={`btn ${label ? "btn--cream room-code-btn--label" : "btn--xs room-code-btn"}`}
        onClick={() => setOpen(true)}
        aria-label={text}
        title={text}
        onMouseDown={(e) => e.preventDefault()}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="none"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinejoin="round"
            d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z"
          />
          <path fill="currentColor" d="M13 13h3.4v3.4H13zM17.8 17.8h3.4v3.4h-3.4zM17.8 13h3.4v2.6h-3.4zM13 18.6h2.6v2.6H13z" />
        </svg>
        {label && text}
      </button>
      {open &&
        (isMobile ? (
          <Drawer className="room-code-modal" title={title} heading={null} onClose={() => setOpen(false)}>
            {body}
          </Drawer>
        ) : (
          <Modal className="room-code-modal" label={title} onClose={() => setOpen(false)}>
            {body}
          </Modal>
        ))}
    </>
  );
}
