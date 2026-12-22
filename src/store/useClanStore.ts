import { create } from "zustand";

import { setClanBadge } from "./useClanBadges";

import { getMyClans, type Clan } from "../services/clans";
import useGameStore from "./useGameStore";

export type ClanView = "list" | "create" | "join" | "detail";

interface ClanState {
  open: boolean;
  view: ClanView;
  /** Code being joined (typed or from a ?clan= link) */
  joinCode: string;
  /** Clan shown in "detail" */
  selectedId: string | null;
  /** The account's clans (null: not loaded yet) */
  clans: Clan[] | null;
  /** Shown inside "Mi usuario" (not as a window): opening a view doesn't
   *  open the window */
  embedded: boolean;
  setEmbedded: (v: boolean) => void;
  /** A guest opened an invite: back to it once signed in */
  resumeJoin: boolean;
  setResumeJoin: (v: boolean) => void;
  openList: () => void;
  openJoin: (code?: string) => void;
  openDetail: (id: string) => void;
  setView: (view: ClanView) => void;
  close: () => void;
  /** A room for this clan was asked for (its page): the start screen makes it */
  playRequest: string | null;
  requestPlay: (clanName: string | null) => void;
  /** Reads the account's clans again */
  load: () => Promise<void>;
  /** A clan changed (joined, created, kicked…): replace it in the list */
  upsert: (clan: Clan) => void;
  remove: (id: string) => void;
  /** Signed out */
  clear: () => void;
}

/** A clan with a new name: "PLAY AS" and the room's group keep it (they
 *  remember it by its name) */
function followNames(before: Clan[] | null, now: Clan[]) {
  const { soloClan, groupName, setSoloClan, setGroupName } = useGameStore.getState();
  for (const c of now) {
    const old = before?.find((b) => b.id === c.id)?.name;
    if (!old || old === c.name) continue;
    if (soloClan === old) setSoloClan(c.name);
    if (groupName === old) setGroupName(c.name);
  }
}

const useClanStore = create<ClanState>()((set, get) => ({
  open: false,
  view: "list",
  joinCode: "",
  selectedId: null,
  clans: null,
  resumeJoin: false,
  embedded: false,
  setEmbedded: (embedded) => set({ embedded }),
  setResumeJoin: (resumeJoin) => set({ resumeJoin }),

  openList: () => {
    set({ open: !get().embedded, view: "list" });
    void get().load();
  },
  openJoin: (code = "") => set({ open: !get().embedded, view: "join", joinCode: code }),
  openDetail: (id) => set({ open: !get().embedded, view: "detail", selectedId: id }),
  setView: (view) => set({ view }),
  close: () => set({ open: false }),
  playRequest: null,
  requestPlay: (playRequest) => set({ playRequest, ...(playRequest ? { open: false } : {}) }),

  load: async () => {
    try {
      const clans = await getMyClans();
      followNames(get().clans, clans);
      set({ clans });
    } catch {
      /* offline / guest: keep what there was */
    }
  },
  upsert: (clan) => {
    // Its emblem as it is now, also in the rankings
    setClanBadge(clan.id, { emblem: clan.emblem, color: clan.color, ink: clan.ink });
    const list = get().clans ?? [];
    followNames(list, [clan]);
    const exists = list.some((c) => c.id === clan.id);
    set({
      clans: clan.is_member
        ? exists
          ? list.map((c) => (c.id === clan.id ? clan : c))
          : [...list, clan]
        : list.filter((c) => c.id !== clan.id),
    });
  },
  remove: (id) => set({ clans: (get().clans ?? []).filter((c) => c.id !== id) }),
  clear: () => set({ clans: null, open: false }),
}));

export default useClanStore;
