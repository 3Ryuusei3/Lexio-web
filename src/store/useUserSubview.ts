import { create } from "zustand";

/**
 * "Mi usuario": a view inside a section (customizing, deleting the account)
 * hides the section tabs; the top "back" goes back to the section (this)
 * instead of leaving. wantEdit: the customizing view asked for from outside
 * ("Mi cuenta" / its icon on top).
 */
const useUserSubview = create<{
  back: (() => void) | null;
  setBack: (back: (() => void) | null) => void;
  /** Phones, editing the profile: its buttons take the bottom menu's place */
  editing: boolean;
  setEditing: (editing: boolean) => void;
  wantEdit: boolean;
  setWantEdit: (wantEdit: boolean) => void;
  /** The game history's own screen (from CUENTA), in place of the page */
  history: boolean;
  /** The user's page height when the history opened (desktop: the same) */
  historyHeight: number | null;
  setHistory: (history: boolean, height?: number | null) => void;
}>((set) => ({
  history: false,
  historyHeight: null,
  setHistory: (history, height = null) => set({ history, historyHeight: height }),
  back: null,
  setBack: (back) => set({ back }),
  editing: false,
  setEditing: (editing) => set({ editing }),
  wantEdit: false,
  setWantEdit: (wantEdit) => set({ wantEdit }),
}));

export default useUserSubview;
