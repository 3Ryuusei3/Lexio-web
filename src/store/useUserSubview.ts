import { create } from "zustand";

/**
 * "Mi usuario": a view inside a section (the icon, the name, deleting the
 * account) hides the section tabs; the top "back" goes back to the section
 * (this) instead of leaving.
 */
const useUserSubview = create<{
  back: (() => void) | null;
  setBack: (back: (() => void) | null) => void;
}>((set) => ({
  back: null,
  setBack: (back) => set({ back }),
}));

export default useUserSubview;
