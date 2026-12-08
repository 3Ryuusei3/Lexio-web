import { create } from "zustand";
import type { User } from "@supabase/supabase-js";

import i18n from "i18next";

import { showToast } from "../atoms/Toast";
import { supabase } from "../lib/supabase";
import {
  cacheProfile,
  fetchProfile,
  readCachedProfile,
  setProfileLanguage,
  takeOAuthReturnError,
  type Profile,
} from "../services/auth";
import useClanStore from "./useClanStore";
import useFriendsStore from "./useFriendsStore";
import useNoticesStore from "./useNoticesStore";
import useGameStore from "./useGameStore";
import { setUserIcon } from "./useUserIcons";
import { mergeRemoteHowto } from "../utils/howtoSeen";
import { loadLanguage, savedLanguage, type Language } from "../i18n/config";
import { getWordLanguage, setWordLanguage } from "../i18n/playLanguage";

/** The account's languages: the saved ones are applied; none yet (new
 *  account, or one from before) -> the device's are saved to it */
const syncLanguage = (p: Profile): Profile => {
  if (p.language === "es" || p.language === "en") {
    if (p.language !== savedLanguage()) void loadLanguage(p.language);
    const words = p.word_language === "es" || p.word_language === "en" ? p.word_language : null;
    if (words !== getWordLanguage()) setWordLanguage(words);
    return p;
  }
  const own = savedLanguage();
  const words = getWordLanguage();
  // (a server without the migration: they stay unsaved, nothing else)
  void setProfileLanguage(own, words).catch(() => {});
  return { ...p, language: own, word_language: words };
};

/** The account's copy of both languages (the device's are already set) */
const saveLanguages = (get: () => AuthState, set: (s: Partial<AuthState>) => void) => {
  const profile = get().profile;
  if (get().status !== "account" || !profile) return;
  const language = savedLanguage();
  const words = getWordLanguage();
  if (profile.language === language && (profile.word_language ?? null) === words) return;
  const next = { ...profile, language, word_language: words };
  cacheProfile(next);
  set({ profile: next });
  void setProfileLanguage(language, words).catch(() => {});
};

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
  /** The player's interface language (the device's, and the account's) */
  setLanguage: (language: Language) => Promise<void>;
  /** The words' language (null: the interface's), device and account */
  setWordLanguage: (words: Language | null) => void;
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
    const { profile: fetched, failed } = await fetchProfile(user.id);
    if (failed) {
      // Offline: keep the saved profile (or wait for the next refresh)
      if (!cached) set({ user });
      return;
    }
    const profile = fetched && syncLanguage(fetched);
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
              // (the RPCs don't send it back either)
              language: next.language ?? prev.language,
              word_language:
                next.word_language !== undefined ? next.word_language : prev.word_language,
            }
          : syncLanguage(next);
      cacheProfile(profile);
      shareIcon(profile);
      set({ profile, status: "account" });
      useGameStore.getState().setPlayerName(profile.name);
    },

    setLanguage: async (language) => {
      await loadLanguage(language);
      saveLanguages(get, set);
    },

    setWordLanguage: (words) => {
      setWordLanguage(words);
      saveLanguages(get, set);
    },

    refresh: async () => {
      const { data } = await supabase.auth.getUser();
      await apply(data.user ?? null);
    },
  };
});

export default useAuthStore;
