import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import type { GameModeId } from "../modes/types";
import { usePlayLanguage } from "../i18n/playLanguage";
import { MODE_SYMBOL } from "./ModePicker";
import { MODE_TAGS, TAG_ICON } from "./modeTags";

/** How long each mode stays before the next one comes in */
const STEP_MS = 10000;

/**
 * Desktop, the first visit: what can be played, one mode at a time (its
 * symbol, name, what it is and where), passing by itself; the arrows and
 * the dots move it by hand, and it stops while the pointer is on it.
 */
export default function WelcomeModes() {
  const { t } = useTranslation();
  // (no daily challenge in English: its word is Spanish)
  const playLanguage = usePlayLanguage();
  const modes = (["arcade", "babel", "sprint", "daily", "fiesta"] as GameModeId[]).filter(
    (m) => m !== "daily" || playLanguage !== "en",
  );
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const current = modes[index % modes.length];

  useEffect(() => {
    if (paused) return;
    const id = window.setTimeout(() => setIndex((i) => (i + 1) % modes.length), STEP_MS);
    return () => window.clearTimeout(id);
  }, [index, paused, modes.length]);

  const go = (step: number) => setIndex((i) => (i + step + modes.length) % modes.length);

  return (
    <div
      className="welcome-modes"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <h2 className="mode-picker__title welcome-modes__title">{t("welcome.modesTitle")}</h2>

      {/* key: each mode comes in with its own entrance */}
      <div key={current} className={`welcome-modes__slide welcome-modes__slide--${current}`}>
        <span className="mode-tile__icon welcome-modes__icon" aria-hidden="true">
          {MODE_SYMBOL[current]}
        </span>
        <h3 className="welcome-modes__name">{t(`modes.${current}`)}</h3>
        <p className="welcome-modes__desc">{t(`home.modeDesc.${current}`)}</p>
        <p className="welcome-modes__explain">{t(`home.explain.${current}`)}</p>
        <span className="mode-tile__tags">
          {(MODE_TAGS[current] ?? []).map((tag) => (
            <span key={tag} className={`mode-tile__tag mode-tile__tag--${tag}`}>
              <span
                className="mode-tile__tag-icon"
                style={{ "--icon": `url("${TAG_ICON[tag]}")` } as React.CSSProperties}
                aria-hidden="true"
              />
              {t(`home.tags.${tag}`)}
            </span>
          ))}
        </span>
      </div>

      <div className="welcome-modes__nav">
        <button
          type="button"
          className="btn btn--xs btn--ghost welcome-modes__arrow"
          onClick={() => go(-1)}
          aria-label={t("welcome.modesPrev")}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
        <div className="welcome-modes__dots">
          {modes.map((m, i) => (
            <button
              key={m}
              type="button"
              className={`welcome-modes__dot welcome-modes__dot--${m} ${m === current ? "is-on" : ""}`}
              onClick={() => setIndex(i)}
              aria-label={t(`modes.${m}`)}
              aria-current={m === current}
            />
          ))}
        </div>
        <button
          type="button"
          className="btn btn--xs btn--ghost welcome-modes__arrow"
          onClick={() => go(1)}
          aria-label={t("welcome.modesNext")}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 5l7 7-7 7" />
          </svg>
        </button>
      </div>
    </div>
  );
}
