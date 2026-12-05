/**
 * "Cómo se juega": a full-screen walkthrough of a mode, step by step (a
 * picture made of the game's pieces, a short title and a line or two).
 * Opens on its own the first time a mode is entered (see utils/howtoSeen)
 * and from each mode's "CÓMO JUGAR A …" button. Finishing it or skipping
 * it saves it as seen.
 *
 * Opened by itself (intro), it starts with a cover that asks first
 * ("¡PRIMERA VEZ EN BABEL!", VER CÓMO SE JUEGA / AHORA NO): a sheet from
 * the bottom on phones, a card in the middle on desktop, over the menu.
 * VER grows it into the walkthrough; AHORA NO closes it and it won't open
 * by itself again (the mode's button stays highlighted until it is seen).
 * Everything comes in and goes out animated; steps slide to the side.
 *
 * Phones: progress on top, SALTAR, the picture, the text and the buttons at
 * the bottom (they never move: the last step's note has its room reserved
 * above them); swipe to move. Desktop: the picture on the left, the steps'
 * index (clickable) on the right, the text under the picture; ↑ ↓ (the
 * index is a column; ← → also work) and Esc.
 */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import useMobileLayout from "../hooks/useMobileLayout";
import { markHowtoLater, markHowtoSeen, type HowtoMode } from "../utils/howtoSeen";
import { preloadSfx, sfx } from "../utils/sfx";
import { MODE_SYMBOL } from "./ModePicker";
import { useSlides } from "./onboarding/slides";
import logo from "../assets/lexio-logo.svg";

const LEXIO_ICON = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" d="M6 5l12 14M18 5 6 19" />
  </svg>
);

const BackIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" d="M15 5l-7 7 7 7" />
  </svg>
);

interface Props {
  mode: HowtoMode;
  isOpen: boolean;
  onClose: () => void;
  /** Opened by itself: starts with the cover that asks first */
  intro?: boolean;
}

/** How long the way out takes (the CSS animations last this) */
const OUT_MS = 260;

export default function ModeOnboarding({ mode, isOpen, onClose, intro = false }: Props) {
  const { t } = useTranslation();
  const mobile = useMobileLayout();
  const slides = useSlides(mode);
  const n = slides.length;
  const [step, setStep] = useState(0);
  // The cover (opened by itself) or the steps; leaving: animating out
  const [phase, setPhase] = useState<"cover" | "steps">(intro ? "cover" : "steps");
  const [leaving, setLeaving] = useState(false);
  // Which way the last move went (the new step slides in from that side)
  const [dir, setDir] = useState<"fwd" | "back">("fwd");
  // Grown from the cover (VER): the walkthrough comes in from it
  const [fromCover, setFromCover] = useState(false);
  const touchX = useRef<number | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    preloadSfx("step", "howtoDone");
    // Opened by the player (the cover that offers it by itself stays quiet)
    if (!intro) sfx("howto", { volume: 0.4 });
    setStep(0);
    setPhase(intro ? "cover" : "steps");
    setLeaving(false);
    setFromCover(false);
  }, [isOpen, mode, intro]);

  const leave = (then: () => void) => {
    if (leaving) return;
    setLeaving(true);
    window.setTimeout(() => {
      then();
      onClose();
    }, OUT_MS);
  };
  const close = () => leave(() => markHowtoSeen(mode));
  const later = () => leave(() => markHowtoLater(mode));
  const see = () => {
    sfx("step", { volume: 0.35 });
    setFromCover(true);
    setPhase("steps");
  };
  const go = (i: number) => {
    const to = Math.max(0, Math.min(n - 1, i));
    if (to === step) return;
    setDir(to > step ? "fwd" : "back");
    // A tiny pluck that climbs a little with each step (lower going back)
    sfx("step", { volume: 0.35, rate: to > step ? 1 + to * 0.04 : 0.9 });
    setStep(to);
  };
  const next = () => {
    if (step < n - 1) return go(step + 1);
    // The last step's ¡A JUGAR! (skipping stays quiet)
    if (!leaving) sfx("howtoDone", { volume: 0.4 });
    close();
  };
  const prev = () => go(step - 1);

  // Keyboard (desktop): arrows to move, Esc to skip
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (phase === "cover") {
        if (e.key === "Escape") later();
        return;
      }
      // (desktop: the steps are a column, so ↑ ↓; ← → work too)
      if (e.key === "Enter" && (e.target as HTMLElement | null)?.tagName !== "BUTTON") {
        e.preventDefault();
        next();
      } else if (e.key === "ArrowDown" || e.key === "ArrowRight") {
        e.preventDefault();
        next();
      } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
        e.preventDefault();
        prev();
      }
      else if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, step, n, phase, leaving]);

  if (!isOpen) return null;

  const key = (k: string) => `onboarding.${mode}.s${step + 1}.${k}`;
  const name = mode === "lexio" ? "LEXIO" : t(`modes.${mode}`);
  const button = t(`gameStart.howToPlayIn.${mode}`);
  const isLast = step === n - 1;
  const note = t(key("note"), { defaultValue: "" });
  const icon = mode === "lexio" ? LEXIO_ICON : MODE_SYMBOL[mode];

  const segs = (
    <div className="ob-segs" aria-hidden="true">
      {slides.map((_, i) => (
        <span key={i} className={`ob-seg ${i < step ? "is-done" : i === step ? "is-on" : ""}`} />
      ))}
    </div>
  );
  // (desktop: the text goes in the stage, centred under the picture)
  const stage = (inner?: ReactNode) => (
    <div className="ob-stage">
      <span key={`n${step}`} className="ob-step">
        {step + 1} / {n}
      </span>
      <div key={`s${step}`} className={`ob-slide ob-slide--${dir}`}>
        {slides[step]}
      </div>
      {inner}
    </div>
  );
  const copy = (
    <div key={`c${step}`} className={`ob-copy ob-slide ob-slide--${dir}`} aria-live="polite">
      <h2>{t(key("h"))}</h2>
      <p>{t(key("p"))}</p>
      {note && <div className="ob-note">{note}</div>}
    </div>
  );
  const nav = (
    <div className="ob-nav">
      <button type="button" className="btn ob-back" onClick={prev} disabled={step === 0} aria-label={t("onboarding.common.back")}>
        <BackIcon />
      </button>
      <button type="button" className={`btn ob-next ${isLast ? "is-last" : ""}`} onClick={next}>
        {isLast ? t("onboarding.common.play") : `${t("onboarding.common.next")} ›`}
      </button>
    </div>
  );
  const badge = (
    <div className="ob-top">
      <span className="ob-badge">{icon}</span>
      <div className="ob-title">
        <small>{t("onboarding.common.howto")}</small>
        <b>{name}</b>
      </div>
      {mobile && (
        <button type="button" className="btn ob-skip" onClick={close}>
          {t("onboarding.common.skip")}
        </button>
      )}
    </div>
  );

  if (phase === "cover")
    return createPortal(
      <div
        className={`ob-cover ob-cover--${mobile ? "m" : "d"} ob--${mode} ${leaving ? "is-leaving" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={t("onboarding.common.firstTime", { mode: name })}
        onClick={later}
      >
        <div className="ob-cover__card" onClick={(e) => e.stopPropagation()}>
          <span className="ob-badge ob-cover__badge">{icon}</span>
          <h2 className="screen-ribbon ob-cover__ribbon">
            {mode === "lexio" ? t("onboarding.common.firstTimeLexio") : t("onboarding.common.firstTime", { mode: name })}
          </h2>
          <p className="ob-cover__text">
            {t(mode === "lexio" ? "onboarding.common.introLexio" : "onboarding.common.intro", { n })}
          </p>
          <div className="ob-cover__actions">
            <button type="button" className="btn ob-next" onClick={see}>
              {t("onboarding.common.see")}
            </button>
            <button type="button" className="btn ob-later" onClick={later}>
              {t("onboarding.common.later")}
            </button>
          </div>
        </div>
      </div>,
      document.body,
    );

  return createPortal(
    <div
      className={`ob ob--${mobile ? "m" : "d"} ob--${mode} ${fromCover ? "is-grown" : "is-entering"} ${leaving ? "is-leaving" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label={t("onboarding.common.title", { mode: name })}
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX.current === null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        touchX.current = null;
        if (Math.abs(dx) < 50) return;
        if (dx < 0) {
          if (step < n - 1) go(step + 1);
        } else prev();
      }}
      style={{ "--steps": n } as CSSProperties}
    >
      <div className="ob-dots" aria-hidden="true" />
      {mobile ? (
        <>
          {badge}
          {segs}
          {stage()}
          {copy}
          <p className="ob-again">{isLast ? t("onboarding.common.again", { button }) : ""}</p>
          {nav}
        </>
      ) : (
        <>
          <div className="ob-dtop">
            <img src={logo} alt="LEXIO" className="ob-logo-img" />
            {segs}
            <button type="button" className="btn ob-skip" onClick={close}>
              ✕ {t("onboarding.common.skip")}
            </button>
          </div>
          <div className="ob-dmain">
            <div className="ob-dstage">{stage(copy)}</div>
            <div className="ob-side">
              {badge}
              <ul className="ob-index">
                {slides.map((_, i) => (
                  <li key={i}>
                    <button
                      type="button"
                      className={`btn ob-ix ${i < step ? "is-done" : i === step ? "is-on" : ""}`}
                      onClick={() => go(i)}
                    >
                      <i>{i < step ? "✓" : i + 1}</i>
                      {t(`onboarding.${mode}.s${i + 1}.h`)}
                    </button>
                  </li>
                ))}
              </ul>
              {nav}
            </div>
          </div>
          <div className="ob-keys">
            <span>
              <kbd>↑</kbd>
              <kbd>↓</kbd>
              {t("onboarding.common.keysMove")}
            </span>
            <span>
              <kbd>ESC</kbd>
              {t("onboarding.common.keysSkip")}
            </span>
            <span>{t("onboarding.common.again", { button })}</span>
          </div>
        </>
      )}
    </div>,
    document.body,
  );
}
