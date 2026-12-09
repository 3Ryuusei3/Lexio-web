import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import useGameStore from "../store/useGameStore";
import { leaveRoom } from "../services/multiplayer";
import { roomRealtime } from "../realtime/roomRealtime";
import { showToast } from "./Toast";

/**
 * Host: takes a player out of the room. A first tap arms it (it asks "¿SACAR?"),
 * a second one does it; their phone finds out and goes to the start screen.
 */
export default function KickButton({ playerId, name }: { playerId: number; name: string }) {
  const { t } = useTranslation();
  const roomCode = useGameStore((s) => s.roomCode);
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  // Armed for a moment only
  useEffect(() => {
    if (!armed) return;
    const id = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(id);
  }, [armed]);

  const kick = async () => {
    if (!roomCode || busy) return;
    if (!armed) {
      setArmed(true);
      return;
    }
    setBusy(true);
    const { error } = await leaveRoom(roomCode, playerId);
    setBusy(false);
    setArmed(false);
    if (error) showToast(t("room.kickError"), "error");
    else void roomRealtime.resync();
  };

  return (
    <button
      type="button"
      className={`btn btn--xs kick-btn ${armed ? "btn--lose is-armed" : "btn--ghost"}`}
      onClick={(e) => {
        e.stopPropagation();
        void kick();
      }}
      disabled={busy}
      aria-label={t("room.kick", { name })}
      title={t("room.kick", { name })}
    >
      {armed ? (
        t("room.kickSure")
      ) : (
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M4 4l8 8M12 4l-8 8" />
        </svg>
      )}
    </button>
  );
}
