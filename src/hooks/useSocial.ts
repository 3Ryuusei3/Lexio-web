import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import i18n from "i18next";

import { showToast } from "../atoms/Toast";
import { supabase } from "../lib/supabase";
import { heartbeat } from "../services/notifications";
import useAuthStore from "../store/useAuthStore";
import useFriendsStore from "../store/useFriendsStore";
import useGameStore from "../store/useGameStore";
import useNoticesStore from "../store/useNoticesStore";
import useJoinRoom from "./useJoinRoom";

/** Screens where the player isn't in a game (can be invited) */
const FREE_MODES = new Set(["start", "lost"]);
const BEAT_MS = 45_000;

/**
 * Accounts: notices and friends (read at sign-in, when the game comes back
 * to the front and whenever the server pings user:<id>), the presence
 * heartbeat (online / playing what) and "UNIRSE" on an invite.
 */
export default function useSocial() {
  const navigate = useNavigate();
  const userId = useAuthStore((s) => (s.status === "account" ? (s.user?.id ?? null) : null));
  const mode = useGameStore((s) => s.mode);
  const gameMode = useGameStore((s) => s.gameMode);
  const roomCode = useGameStore((s) => s.roomCode);
  const players = useGameStore((s) => s.players);

  // Notices + friends, and the ping that says there's something new
  useEffect(() => {
    if (!userId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        void useNoticesStore.getState().load();
        void useFriendsStore.getState().load();
      }, 250);
    };
    load();
    const channel = supabase
      .channel(`user:${userId}`, { config: { broadcast: { self: false, ack: false } } })
      .on("broadcast", { event: "notify" }, load)
      .subscribe();
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      void supabase.removeChannel(channel);
    };
  }, [userId]);

  // Presence: now and every ~45 s while the game is on screen
  const playing = !FREE_MODES.has(mode);
  const room = players === "multi" && playing ? roomCode || null : null;
  useEffect(() => {
    if (!userId) return;
    const beat = () => {
      if (document.visibilityState !== "visible") return;
      void heartbeat(playing ? "playing" : "online", playing ? gameMode : null, room).catch(
        () => {},
      );
    };
    beat();
    const id = setInterval(beat, BEAT_MS);
    document.addEventListener("visibilitychange", beat);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", beat);
    };
  }, [userId, playing, gameMode, room]);

  // "UNIRSE" on an invite: straight into the room (from the start screen)
  const joinRequest = useNoticesStore((s) => s.joinRequest);
  const { join } = useJoinRoom();
  useEffect(() => {
    if (!joinRequest) return;
    useNoticesStore.getState().requestJoin(null);
    const s = useGameStore.getState();
    if (s.mode !== "start") {
      showToast(i18n.t("notices.finishFirst"), "warning", 3000);
      return;
    }
    void (async () => {
      s.setUserOpen(false);
      if (await join(joinRequest, s.playerName)) navigate(`/game?id=${joinRequest}`);
      else showToast(i18n.t("notices.closed"), "error", 3000);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [joinRequest]);
}
