import { Suspense, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import { RoomInvitePanel } from "../lazyScreens";
import { useRoomRealtimeStore } from "../realtime/roomRealtime";
import { isOpenRoomState } from "../services/multiplayer";
import useGameStore from "../store/useGameStore";
import closeIcon from "../assets/close.svg";

/** The room can still be joined, and this device is in it */
export function useRoomJoinable(): boolean {
  const inRoom = useGameStore((s) => s.players === "multi" && !!s.role && !!s.roomId);
  const open = useRoomRealtimeStore((s) => isOpenRoomState(s.room?.state));
  return inRoom && open;
}

/**
 * Once a room's game is on: its QR and code in a window, for whoever comes
 * late or has to come back in. An icon in the header of the screens between
 * levels, never during one, and never left of "¿falta algo?"; `label`: a
 * whole button (a phone's menu in FIESTA).
 */
export default function RoomCodeButton({ label = false }: { label?: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const code = useGameStore((s) => s.roomCode);
  const joinable = useRoomJoinable();
  if (!joinable) return null;
  const text = t("room.showCode");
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
        createPortal(
          <div className="modal open" onClick={() => setOpen(false)} role="presentation">
            <div
              className="modal__content room-code-modal"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-label={t("room.roomTitle", { code })}
            >
              <button
                type="button"
                className="modal__close btn btn--lost btn--xs"
                onClick={() => setOpen(false)}
                aria-label={t("common.close")}
              >
                <img src={closeIcon} alt="" width={16} height={16} />
              </button>
              <h2 className="won">{t("room.joinIn")}</h2>
              <Suspense fallback={null}>
                <RoomInvitePanel />
              </Suspense>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
