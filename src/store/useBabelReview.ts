import { create } from "zustand";

/** Screens between floors that can be looked at again */
export type BabelReviewView = "score" | "summary" | "choice";

/**
 * BABEL, between floors: going back to look at a screen already passed
 * (the floor's points, its summary, the cards offered). Only on this
 * device: in a room each one looks back on their own, the run goes on.
 */
interface BabelReviewStore {
  view: BabelReviewView | null;
  setView: (view: BabelReviewView | null) => void;
}

const useBabelReview = create<BabelReviewStore>()((set) => ({
  view: null,
  setView: (view) => set({ view }),
}));

export default useBabelReview;
