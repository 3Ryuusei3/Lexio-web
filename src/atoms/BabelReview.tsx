import { useEffect } from "react";
import { useTranslation } from "react-i18next";

import useBabelStore from "../store/useBabelStore";
import useBabelReview, { type BabelReviewView } from "../store/useBabelReview";
import useMobileLayout from "../hooks/useMobileLayout";
import BabelTowerButton from "./BabelTowerButton";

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

/** Where "›" goes from a screen being looked at: the next one passed, or
 *  back to where the run is (null) */
const forwardFrom = (from: BabelReviewView): BabelReviewView | null => {
  const passed = passedViews();
  const i = passed.indexOf(from);
  return i >= 0 && i < passed.length - 1 ? passed[i + 1] : null;
};

/** The order of the screens between floors (the live one last) */
const rank = (view: BabelReviewView | null) =>
  view === null ? 3 : view === "score" ? 0 : view === "summary" ? 1 : 2;

/** Goes to a screen; the next one comes in from the side it's on */
const go = (from: BabelReviewView | null, to: BabelReviewView | null) => {
  document.documentElement.dataset.babelDir = rank(to) < rank(from) ? "back" : "fwd";
  useBabelReview.getState().setView(to);
};

const Arrow = ({ back }: { back: boolean }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={back ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
  </svg>
);

/**
 * Between floors: the screen's buttons with an arrow on each side, to look
 * again at the screens already passed (the floor's points, its summary, the
 * cards offered) and come back. Desktop: an empty slot keeps the main button
 * centred when only one arrow goes. Phones: the tower's button at the end.
 */
export function BabelNavArrows({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const view = useBabelReview((s) => s.view);
  const isMobile = useMobileLayout();
  // (re-render when the run moves on)
  useBabelStore((s) => s.phase);
  useBabelStore((s) => s.results.length);
  const back = backFrom(view);
  const fwd = view !== null;
  const any = !!back || fwd;
  const slot = (side: "back" | "fwd") =>
    any && !isMobile ? (
      <span className={`babel-nav-arrow babel-nav-arrow--${side} is-empty`} aria-hidden="true" />
    ) : null;
  return (
    <>
      {back ? (
        <button
          type="button"
          className="babel-nav-arrow babel-nav-arrow--back"
          onClick={() => go(view, back)}
          aria-label={t("babel.review.back")}
        >
          <Arrow back />
        </button>
      ) : (
        slot("back")
      )}
      {children}
      {fwd ? (
        <button
          type="button"
          className="babel-nav-arrow babel-nav-arrow--fwd"
          onClick={() => go(view, forwardFrom(view))}
          aria-label={t("babel.review.forward")}
        >
          <Arrow back={false} />
        </button>
      ) : (
        slot("fwd")
      )}
      <BabelTowerButton />
    </>
  );
}

/** Looking at a past screen: back to where the run is (its name), the arrows
 *  beside it */
export function BabelReviewActions({ view }: { view: BabelReviewView }) {
  const { t } = useTranslation();
  // Named by where the run is now (presala, tienda, evento…)
  const phase = useBabelStore((s) => s.phase);
  return (
    <BabelNavArrows>
      <button
        type="button"
        className="btn btn--babel babel-climb-btn"
        onClick={() => go(view, null)}
        autoFocus
      >
        {t(`babel.review.to.${phase}`, { defaultValue: t("babel.review.return") })} ›
      </button>
    </BabelNavArrows>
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
