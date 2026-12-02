import { create } from "zustand";

import { getFriends, type Friend } from "../services/friends";

interface FriendsState {
  /** The account's friends and requests (null: not loaded yet) */
  friends: Friend[] | null;
  /** Name from a ?friend= link: asked to add in "Mi usuario" */
  invite: string | null;
  setInvite: (name: string | null) => void;
  load: () => Promise<void>;
  /** A row changed (sent, accepted…): replace it in the list */
  upsert: (friend: Friend) => void;
  remove: (userId: string) => void;
  /** Signed out */
  clear: () => void;
}

const useFriendsStore = create<FriendsState>()((set, get) => ({
  friends: null,
  invite: null,
  setInvite: (invite) => set({ invite }),
  load: async () => {
    try {
      set({ friends: await getFriends() });
    } catch {
      /* offline: keep what there was */
    }
  },
  upsert: (friend) => {
    const list = (get().friends ?? []).filter((f) => f.user_id !== friend.user_id);
    set({ friends: [...list, friend] });
  },
  remove: (userId) =>
    set({ friends: (get().friends ?? []).filter((f) => f.user_id !== userId) }),
  clear: () => set({ friends: null }),
}));

/** Requests waiting for an answer (the badge on "Mi usuario") */
export const useIncomingCount = () =>
  useFriendsStore((s) => s.friends?.filter((f) => f.status === "incoming").length ?? 0);

export default useFriendsStore;
