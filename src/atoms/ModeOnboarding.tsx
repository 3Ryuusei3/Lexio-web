/**
 * "Cómo se juega": a full-screen walkthrough of a mode, step by step (a
 * picture made of the game's pieces, a short title and a line or two).
 * Opens on its own the first time a mode is entered (see utils/howtoSeen)
 * and from each mode's "CÓMO JUGAR A …" button. Finishing it or skipping
 * it saves it as seen.
 *
 * Phones: progress on top, SALTAR, the picture, the text and the buttons at
 * the bottom (they never move: the last step's note has its room reserved
 * above them); swipe to move. Desktop: the picture on the left, the steps'
 * index (clickable) and the text on the right; ← → and Esc.
 */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import useMobileLayout from "../hooks/useMobileLayout";
import { markHowtoSeen, type HowtoMode } from "../utils/howtoSeen";
import { MODE_SYMBOL } from "./ModePicker";
import { useSlides } from "./onboarding/slides";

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
}

export default function ModeOnboarding({ mode, isOpen, onClose }: Props) {
  const { t } = useTranslation();
  const mobile = useMobileLayout();
  const slides = useSlides(mode);
  const n = slides.length;
  const [step, setStep] = useState(0);
  const touchX = useRef<number | null>(null);

  useEffect(() => {
    if (isOpen) setStep(0);
  }, [isOpen, mode]);

  const close = () => {
    markHowtoSeen(mode);
    onClose();
  };
  const go = (i: number) => setStep(Math.max(0, Math.min(n - 1, i)));
  const next = () => (step === n - 1 ? close() : go(step + 1));
  const prev = () => go(step - 1);

  // Keyboard (desktop): arrows to move, Esc to skip
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") next();
      else if (e.key === "ArrowLeft") prev();
      else if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, step, n]);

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
  const stage = (
    <div className="ob-stage">
      <span className="ob-step">
        {step + 1} / {n}
      </span>
      {slides[step]}
    </div>
  );
  const copy = (
    <div className="ob-copy" aria-live="polite">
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

  return createPortal(
    <div
      className={`ob ob--${mobile ? "m" : "d"} ob--${mode}`}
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
          {stage}
          {copy}
          <p className="ob-again">{isLast ? t("onboarding.common.again", { button }) : ""}</p>
          {nav}
        </>
      ) : (
        <>
          <div className="ob-dtop">
            <span className="ob-logo">
              LE<i>X</i>IO
            </span>
            {segs}
            <button type="button" className="btn ob-skip" onClick={close}>
              ✕ {t("onboarding.common.skip")}
            </button>
          </div>
          <div className="ob-dmain">
            <div className="ob-dstage">{stage}</div>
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
              <div className="ob-dcopy">{copy}</div>
              {nav}
            </div>
          </div>
          <div className="ob-keys">
            <span>
              <kbd>←</kbd>
              <kbd>→</kbd>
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
