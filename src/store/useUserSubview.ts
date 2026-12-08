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
  wantEdit: boolean;
  setWantEdit: (wantEdit: boolean) => void;
}>((set) => ({
  back: null,
  setBack: (back) => set({ back }),
  wantEdit: false,
  setWantEdit: (wantEdit) => set({ wantEdit }),
}));

export default useUserSubview;
