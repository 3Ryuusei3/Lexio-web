import { useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import BabelSky from "./BabelSky";
import BabelTower from "./BabelTower";
import closeIcon from "../assets/close.svg";
import { BOSS_FLOOR } from "../modes/babel/floors";
import { skyGround } from "../scenes/babelSkies";
import useBabelStore from "../store/useBabelStore";
import useMobileLayout from "../hooks/useMobileLayout";

/**
 * Phones, between floors and at the end: the last button of the bottom bar, in the same
 * place on every screen, opens the tower with where the run is (also while
 * looking again at a screen already passed). Computers have the tower
 * beside the box.
 */
export default function BabelTowerButton() {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const [open, setOpen] = useState(false);
  const floor = useBabelStore((s) => s.floor);
  const phase = useBabelStore((s) => s.phase);
  const bossId = useBabelStore((s) => s.bossId);
  const won = useBabelStore((s) => s.phase === "finished" && s.won);
  if (!isMobile) return null;
  // (the end of the run: where it fell, or the whole tower and its crown)
  const lost = phase === "life" || (phase === "finished" && !won);
  return (
    <>
      <button
        type="button"
        className="babel-nav-arrow babel-tower-btn"
        onClick={() => setOpen(true)}
        aria-label={t("babel.ante.seeTower")}
        title={t("babel.ante.seeTower")}
      >
        {/* A stepped tower with its door */}
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M9 9V3.5h6V9M6 15V9h12v6M3 20.5V15h18v5.5z" />
        </svg>
      </button>
      {open &&
        createPortal(
          <div className="modal open babel-tower-window" onClick={() => setOpen(false)} role="presentation">
            <div
              className={`modal__content babel-tower-modal ${won ? "is-crowned" : ""}`}
              style={skyGround(bossId)}
              onClick={(ev) => ev.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-label={t("babel.ante.tower")}
            >
              <BabelSky />
              <i className="babel-side-tower__clouds" />
              <button
                type="button"
                className="modal__close btn btn--lost btn--xs"
                onClick={() => setOpen(false)}
                aria-label={t("common.close")}
              >
                <img src={closeIcon} alt="" width={16} height={16} />
              </button>
              <h2 className="highlight">{t("babel.ante.tower")}</h2>
              <BabelTower
                floor={won ? BOSS_FLOOR : floor}
                passed={!lost}
                lost={lost}
                crowned={won}
                atStop={phase === "shop" || phase === "event" ? floor : undefined}
              />
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
