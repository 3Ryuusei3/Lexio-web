import { create } from "zustand";
import { useTranslation } from "react-i18next";

import i18n, { loadLanguage, savedLanguage, type Language } from "./config";

/**
 * Two languages:
 * - the interface's (i18n.language): texts, buttons, explanations.
 * - the game's (this): dictionary, letters, points, rankings, where scores
 *   and word requests go. In order: the room's while in another one's room
 *   (a player invited to an English room reads everything in Spanish and
 *   plays with English words); the player's words language ("IDIOMA" tab);
 *   otherwise the interface's.
 */
interface PlayLanguageState {
  /** The room's language while in someone else's room */
  room: Language | null;
  /** The words' language the player picked (null: the interface's) */
  words: Language | null;
}

/** Where the words' language is kept on the device */
const WORDS_KEY = "lexio-word-language";

function readWords(): Language | null {
  try {
    const v = localStorage.getItem(WORDS_KEY);
    return v === "es" || v === "en" ? v : null;
  } catch {
    return null;
  }
}

const usePlayLanguageStore = create<PlayLanguageState>(() => ({
  room: null,
  words: readWords(),
}));

const asLanguage = (lang: string | undefined): Language => (lang === "en" ? "en" : "es");

/** The room's language while in it (null: out of it, or its own host).
 *  Leaving it also undoes a temporary interface switch (see below) */
export function setRoomLanguage(room: Language | null) {
  if (usePlayLanguageStore.getState().room === room) return;
  usePlayLanguageStore.setState({ room });
  if (!room && asLanguage(i18n.language) !== savedLanguage())
    void loadLanguage(savedLanguage(), { remember: false });
}

/** The words' language (null: the interface's), on the device. The account's
 *  copy is saved by useAuthStore.setWordLanguage */
export function setWordLanguage(words: Language | null) {
  try {
    if (words) localStorage.setItem(WORDS_KEY, words);
    else localStorage.removeItem(WORDS_KEY);
  } catch {
    // private mode: this visit only
  }
  usePlayLanguageStore.setState({ words });
}

/** The words' language the player picked (null: the interface's) */
export const getWordLanguage = () => usePlayLanguageStore.getState().words;
export const useWordLanguage = () => usePlayLanguageStore((s) => s.words);

/** The room's language while in someone else's room (null: none) */
export const useRoomLanguage = () => usePlayLanguageStore((s) => s.room);
export const getRoomLanguage = () => usePlayLanguageStore.getState().room;

/** In someone else's room: read it in its language for a while, without
 *  touching the player's choice (back to it on leaving, or with this again) */
export function setTemporaryInterface(lang: Language) {
  void loadLanguage(lang, { remember: false });
}

/** The game's language now (outside React) */
export function getPlayLanguage(): Language {
  const { room, words } = usePlayLanguageStore.getState();
  return room ?? words ?? asLanguage(i18n.language);
}

/** The game's language (components re-render when it changes) */
export function usePlayLanguage(): Language {
  const room = usePlayLanguageStore((s) => s.room);
  const words = usePlayLanguageStore((s) => s.words);
  const { i18n: inst } = useTranslation();
  return room ?? words ?? asLanguage(inst.language);
}
