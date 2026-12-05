import { create } from "zustand";
import type { User } from "@supabase/supabase-js";

import i18n from "i18next";

import { showToast } from "../atoms/Toast";
import { supabase } from "../lib/supabase";
import {
  cacheProfile,
  fetchProfile,
  readCachedProfile,
  takeOAuthReturnError,
  type Profile,
} from "../services/auth";
import useClanStore from "./useClanStore";
import useFriendsStore from "./useFriendsStore";
import useNoticesStore from "./useNoticesStore";
import useGameStore from "./useGameStore";
import { setUserIcon } from "./useUserIcons";
import { mergeRemoteHowto } from "../utils/howtoSeen";

/** Your own icon also where others' are shown (rankings, friends) */
const shareIcon = (p: Profile) =>
  setUserIcon(
    p.id,
    p.icon ? { icon: p.icon, color: p.icon_color ?? "yellow", ink: p.icon_ink ?? "ink" } : null,
  );

/**
 * Session state (not persisted: Supabase keeps the session itself).
 * - loading: still reading the session
 * - guest: no account (name saved on the device, like before)
 * - needsName: signed in (e.g. first time with Google) without a username yet
 * - account: signed in with a username (check mark)
 */
export type AuthStatus = "loading" | "guest" | "needsName" | "account";

interface AuthState {
  status: AuthStatus;
  user: User | null;
  profile: Profile | null;
  /** Reads the session and follows its changes (once, at startup) */
  init: () => void;
  /** After picking / changing the name or the icon */
  setProfile: (profile: Profile) => void;
  /** Reads the profile again (e.g. after linking Google) */
  refresh: () => Promise<void>;
}

let started = false;

const useAuthStore = create<AuthState>()((set, get) => {
  const apply = async (user: User | null) => {
    if (!user) {
      const wasAccount = get().status === "account";
      cacheProfile(null);
      useClanStore.getState().clear();
      useFriendsStore.getState().clear();
      useNoticesStore.getState().clear();
      set({ status: "guest", user: null, profile: null });
      // Signed out: the account's name isn't usable as a guest
      if (wasAccount) {
        useGameStore.getState().setPlayerName("");
        useGameStore.getState().setSoloClan("");
      }
      return;
    }
    // "Cómo se juega" already seen on another device
    mergeRemoteHowto(user.user_metadata?.howto_seen);
    // Saved profile first: no waiting (nor asking for the name) offline
    const cached = readCachedProfile(user.id);
    if (cached && get().status !== "account") {
      set({ user, profile: cached, status: "account" });
      useGameStore.getState().setPlayerName(cached.name);
    }
    const { profile, failed } = await fetchProfile(user.id);
    if (failed) {
      // Offline: keep the saved profile (or wait for the next refresh)
      if (!cached) set({ user });
      return;
    }
    cacheProfile(profile);
    set({ user, profile, status: profile ? "account" : "needsName" });
    if (profile) {
      useGameStore.getState().setPlayerName(profile.name);
      shareIcon(profile);
    }
  };

  return {
    status: "loading",
    user: null,
    profile: null,

    init: () => {
      if (started) return;
      started = true;
      const returnError = takeOAuthReturnError();
      if (returnError)
        setTimeout(() => showToast(i18n.t(`auth.errors.${returnError}`), "error", 6000), 500);
      void supabase.auth.getSession().then(({ data }) =>
        apply(data.session?.user ?? null),
      );
      supabase.auth.onAuthStateChange((event, session) => {
        if (event === "INITIAL_SESSION") return;
        // Outside the auth callback (Supabase recommends not awaiting there)
        setTimeout(() => void apply(session?.user ?? null), 0);
      });
    },

    setProfile: (next) => {
      // A name change doesn't send the icon back: keep the one we have
      const prev = get().profile;
      const profile: Profile =
        prev && prev.id === next.id
          ? {
              ...next,
              icon: next.icon !== undefined ? next.icon : prev.icon,
              icon_color: next.icon_color ?? prev.icon_color,
              icon_ink: next.icon_ink ?? prev.icon_ink,
            }
          : next;
      cacheProfile(profile);
      shareIcon(profile);
      set({ profile, status: "account" });
      useGameStore.getState().setPlayerName(profile.name);
    },

    refresh: async () => {
      const { data } = await supabase.auth.getUser();
      await apply(data.user ?? null);
    },
  };
});

export default useAuthStore;
