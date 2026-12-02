import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { useRoomRealtimeStore } from "../realtime/roomRealtime";
import { ClanError, joinClanFromRoom } from "../services/clans";
import useAuthStore from "../store/useAuthStore";
import useClanStore from "../store/useClanStore";
import useGameStore from "../store/useGameStore";
import ClanEmblem from "./ClanEmblem";
import { showToast } from "./Toast";

/**
 * End of a clan's room: «¿TE UNES A …?» for the players who aren't members
 * (no code needed: having played the room is enough). Guests are asked to
 * create an account first.
 */
export default function ClanJoinPrompt() {
  const { t } = useTranslation();
  const clan = useRoomRealtimeStore((s) => s.room?.clan ?? null);
  const roomCode = useGameStore((s) => s.roomCode);
  const setNameModalOpen = useGameStore((s) => s.setNameModalOpen);
  const authStatus = useAuthStore((s) => s.status);
  const { clans, load, upsert } = useClanStore();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const isAccount = authStatus === "account";
  useEffect(() => {
    if (clan && isAccount && clans === null) void load();
  }, [clan, isAccount, clans, load]);

  if (!clan || done || !roomCode) return null;
  if (isAccount && (clans === null || clans.some((c) => c.id === clan.id))) return null;

  const join = async () => {
    if (!isAccount) {
      setNameModalOpen(true);
      return;
    }
    setBusy(true);
    try {
      upsert(await joinClanFromRoom(roomCode));
      showToast(t("clans.joined", { name: clan.name }), "success", 3000);
      setDone(true);
    } catch (e) {
      const key = e instanceof ClanError ? e.key : "generic";
      showToast(t(`clans.errors.${key}`), "error", 4000);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="clan-join-prompt">
      <ClanEmblem emblem={clan.emblem} color={clan.color} ink={clan.ink} size="sm" />
      <p className="clan-join-prompt__text">
        {isAccount
          ? t("clans.joinPrompt", { name: clan.name })
          : t("clans.joinPromptGuest", { name: clan.name })}
      </p>
      <button type="button" className="btn btn--sm" onClick={join} disabled={busy}>
        {isAccount ? t("clans.joinButton") : t("auth.signIn")}
      </button>
    </div>
  );
}
