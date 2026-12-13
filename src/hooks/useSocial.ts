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
    // The ping channel only while the app is on screen: in the background
    // its socket would keep the phone's radio awake for nothing (whatever
    // came meanwhile is loaded on coming back). A new one waits until the
    // old one is gone: supabase.channel(topic) would hand back the closing one.
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let closing: Promise<void> = Promise.resolve();
    let alive = true;
    const open = () => {
      void closing.then(() => {
        if (!alive || channel || document.visibilityState !== "visible") return;
        channel = supabase
          .channel(`user:${userId}`, { config: { broadcast: { self: false, ack: false } } })
          .on("broadcast", { event: "notify" }, load)
          .subscribe();
      });
    };
    const close = () => {
      const ch = channel;
      if (!ch) return;
      channel = null;
      closing = (async () => {
        try {
          // (no network: the unsubscribe can hang, 3 s at most)
          await Promise.race([
            supabase.removeChannel(ch),
            new Promise((resolve) => setTimeout(resolve, 3000)),
          ]);
        } catch {
          /* ignore */
        }
        // Not confirmed: out by hand (see roomRealtime.forceRemove)
        if (supabase.getChannels().includes(ch)) {
          try {
            ch.teardown();
          } catch {
            /* ignore */
          }
          (supabase.realtime as unknown as { _remove?: (c: typeof ch) => void })._remove?.(ch);
        }
      })();
    };
    open();
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        open();
        load();
      } else close();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      alive = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      close();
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
