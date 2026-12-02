import { create } from "zustand";
import i18n from "i18next";

import { showToast } from "../atoms/Toast";
import {
  dismissNotification,
  getNotifications,
  markNotificationsRead,
  type Notice,
} from "../services/notifications";
import useGameStore from "./useGameStore";

interface NoticesState {
  /** The account's notices, newest first (null: not loaded yet) */
  notices: Notice[] | null;
  /** "UNIRSE" on an invite: the room to join (GamePage joins it) */
  joinRequest: string | null;
  requestJoin: (code: string | null) => void;
  /** "Mi usuario" opened on this section (e.g. from a toast) */
  openSection: "notices" | "friends" | null;
  setOpenSection: (s: "notices" | "friends" | null) => void;
  /** Desktop "Mi usuario", guest: the notices box asks for the account tab */
  askAccount: boolean;
  setAskAccount: (v: boolean) => void;
  /** Reads them again; new ones (after the first read) show a toast */
  load: () => Promise<void>;
  markAllRead: () => Promise<void>;
  dismiss: (id: number) => Promise<void>;
  clear: () => void;
}

const modeName = (mode: string | null) =>
  mode ? i18n.t(`modes.${mode}`, { defaultValue: mode.toUpperCase() }) : "";

/** One toast for a notice that just arrived */
function toastFor(n: Notice, open: (s: "notices" | "friends") => void, join: (c: string) => void) {
  const name = n.actor_name ?? "";
  if (n.kind === "room_invite" && n.room_code && n.open) {
    const code = n.room_code;
    showToast(
      n.clan
        ? i18n.t("notices.toast.clanInvite", { name, clan: n.clan.name, mode: modeName(n.game_mode) })
        : i18n.t("notices.toast.invite", { name, mode: modeName(n.game_mode) }),
      "info",
      12000,
      { label: i18n.t("notices.join"), onClick: () => join(code) },
    );
  } else if (n.kind === "friend_request") {
    showToast(i18n.t("notices.toast.friendRequest", { name }), "info", 8000, {
      label: i18n.t("notices.see"),
      onClick: () => open("friends"),
    });
  } else if (n.kind === "friend_accepted") {
    showToast(i18n.t("notices.toast.friendAccepted", { name }), "success", 5000);
  }
}

const useNoticesStore = create<NoticesState>()((set, get) => ({
  notices: null,
  joinRequest: null,
  requestJoin: (joinRequest) => set({ joinRequest }),
  openSection: null,
  setOpenSection: (openSection) => set({ openSection }),
  askAccount: false,
  setAskAccount: (askAccount) => set({ askAccount }),

  load: async () => {
    let list: Notice[];
    try {
      list = await getNotifications();
    } catch {
      return; // offline: keep what there was
    }
    const before = get().notices;
    set({ notices: list });
    if (!before) return;
    const known = new Set(before.map((n) => n.id));
    const open = (s: "notices" | "friends") => {
      set({ openSection: s });
      useGameStore.getState().setUserOpen(true);
    };
    list
      .filter((n) => !n.read && !known.has(n.id))
      .slice(0, 3)
      .forEach((n) => toastFor(n, open, (c) => set({ joinRequest: c })));
  },

  markAllRead: async () => {
    const list = get().notices;
    if (!list?.some((n) => !n.read)) return;
    set({ notices: list.map((n) => ({ ...n, read: true })) });
    try {
      await markNotificationsRead();
    } catch {
      /* next load shows them again */
    }
  },

  dismiss: async (id) => {
    set({ notices: (get().notices ?? []).filter((n) => n.id !== id) });
    try {
      await dismissNotification(id);
    } catch {
      /* comes back with the next load */
    }
  },

  clear: () => set({ notices: null, joinRequest: null }),
}));

/** Notices not seen yet (the red count on "Mi usuario") */
export const useUnreadCount = () =>
  useNoticesStore((s) => s.notices?.filter((n) => !n.read).length ?? 0);

export default useNoticesStore;
