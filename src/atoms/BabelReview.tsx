import { useEffect } from "react";
import { useTranslation } from "react-i18next";

import useBabelStore from "../store/useBabelStore";
import useBabelReview, { type BabelReviewView } from "../store/useBabelReview";

/** The screens already passed at this point, in order */
export const passedViews = (): BabelReviewView[] => {
  const { phase, lastChoice, results } = useBabelStore.getState();
  if (results.length === 0) return [];
  if (phase === "summary") return ["score"];
  if (phase === "choice") return ["score", "summary"];
  if (phase === "shop" || phase === "event" || phase === "next") {
    return ["score", "summary", ...(lastChoice ? (["choice"] as const) : [])];
  }
  return [];
};

/** Where "‹" goes from a screen (the live one, or one being looked at) */
const backFrom = (from: BabelReviewView | null): BabelReviewView | null => {
  const passed = passedViews();
  if (from === null) return passed[passed.length - 1] ?? null;
  const i = passed.indexOf(from);
  return i > 0 ? passed[i - 1] : null;
};

/** "‹": to the screen before this one (only screens already passed) */
export function BabelBackButton({ from = null }: { from?: BabelReviewView | null }) {
  const { t } = useTranslation();
  const setView = useBabelReview((s) => s.setView);
  // (re-render when the run moves on)
  useBabelStore((s) => s.phase);
  const target = backFrom(from);
  if (!target) return null;
  return (
    <button
      type="button"
      className="btn btn--ghost babel-back-btn"
      onClick={() => setView(target)}
      aria-label={t("babel.review.back")}
      title={t("babel.review.back")}
    >
      ‹
    </button>
  );
}

/** Looking at a past screen: "‹" further back, "volver" to where the run is */
export function BabelReviewActions({ view }: { view: BabelReviewView }) {
  const { t } = useTranslation();
  const setView = useBabelReview((s) => s.setView);
  return (
    <>
      <BabelBackButton from={view} />
      <button
        type="button"
        className="btn btn--babel babel-climb-btn"
        onClick={() => setView(null)}
        autoFocus
      >
        {t("babel.review.return")} ›
      </button>
    </>
  );
}

/** The run moved on (or a new floor): back to where it is */
export function useResetReview() {
  const phase = useBabelStore((s) => s.phase);
  const floor = useBabelStore((s) => s.floor);
  const setView = useBabelReview((s) => s.setView);
  useEffect(() => {
    setView(null);
  }, [phase, floor, setView]);
}
