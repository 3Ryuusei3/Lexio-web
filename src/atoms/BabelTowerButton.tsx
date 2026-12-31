import { useState } from "react";
import { useTranslation } from "react-i18next";

import BabelSky from "./BabelSky";
import { BabelTowerFloors } from "./BabelTower";
import { BOSS_FLOOR } from "../modes/babel/floors";
import { skyGround } from "../scenes/babelSkies";
import useBabelStore from "../store/useBabelStore";
import useMobileLayout from "../hooks/useMobileLayout";
import Modal, { ModalClose } from "./Modal";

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
  const played = useBabelStore((s) => s.results.length > 0);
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
      {open && (
        <Modal
          className={`babel-tower-modal ${won ? "is-crowned" : ""}`}
          backdropClassName="babel-tower-window"
          label={t("babel.ante.tower")}
          style={skyGround(bossId)}
          onClose={() => setOpen(false)}
          closeButton={false}
        >
          <BabelSky />
          <i className="babel-side-tower__clouds" />
          <ModalClose onClose={() => setOpen(false)} />
          <h2 className="highlight">{t("babel.ante.tower")}</h2>
          {played && <small className="babel-tower-modal__hint">{t("babel.floorSummary.hint")}</small>}
          <BabelTowerFloors
            floor={won ? BOSS_FLOOR : floor}
            passed={!lost}
            lost={lost}
            crowned={won}
            atStop={phase === "shop" || phase === "event" ? floor : undefined}
          />
        </Modal>
      )}
    </>
  );
}
