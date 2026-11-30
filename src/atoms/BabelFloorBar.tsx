/**
 * BABEL pieces of the game screen: the boss ribbon over the board, the
 * buttons next to the input (congelar, subir), the captain's strip in rooms
 * and the "tus cartas" window.
 */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import useBabelStore from "../store/useBabelStore";
import useGameStore from "../store/useGameStore";
import useCaptainName from "../modes/babel/useCaptainName";
import { sendBabelAction } from "../modes/babel/room";
import type { BabelFloorState } from "../modes/babel/useBabelFloor";
import { FLOORS } from "../modes/babel/floors";
import { FREEZE_SECONDS } from "../modes/babel/controller";
import BabelGlyph from "./BabelGlyph";
import BabelOwnedCards from "../components/babel/BabelOwnedCards";
import { showToast } from "./Toast";
import closeIcon from "../assets/close.svg";

export function FreezeIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="babel-icon">
      <path d="M12 2v20M4 6l16 12M20 6 4 18" />
    </svg>
  );
}
export function HeartIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="babel-heart">
      <path d="M12 20s-7-4.4-9-9a4.6 4.6 0 0 1 9-2.5A4.6 4.6 0 0 1 21 11c-2 4.6-9 9-9 9z" />
    </svg>
  );
}
export function Coin() {
  return (
    <span className="babel-coin" aria-hidden="true">
      $
    </span>
  );
}

/** A notice of the run as text ("eventCard:<id>", "eventUpgrade:<id>",
 *  "skipped:<floor>") */
export const noticeText = (
  t: (key: string, o?: Record<string, string>) => string,
  notice: string,
) =>
  notice.startsWith("eventCard:")
    ? t("babel.event.gotCard", {
        card: t(`babel.cards.${notice.slice("eventCard:".length)}.name`),
      })
    : notice.startsWith("eventUpgrade:")
      ? t("babel.event.improved", {
          card: t(`babel.cards.${notice.slice("eventUpgrade:".length)}.name`),
        })
      : notice.startsWith("skipped:")
        ? t("babel.skipped", { floor: notice.slice("skipped:".length) })
        : t(`babel.${notice}`);

/** Something that happened before this floor (event card…): once */
export function useBabelNotice() {
  const { t } = useTranslation();
  useEffect(() => {
    const { notice, patch } = useBabelStore.getState();
    if (!notice) return;
    showToast(noticeText(t, notice), "info", 3500);
    patch({ notice: null });
  }, [t]);
}

/** Boss: its name and phase over the board; "¡APAGÓN!" while it lasts */
export function BabelBossRibbon({ babel }: { babel: BabelFloorState }) {
  const { t } = useTranslation();
  const bossId = useBabelStore((s) => s.bossId);
  if (!babel.isBoss || !bossId) return null;
  return (
    <>
      <div className="babel-boss-ribbon" role="status">
        {t(`babel.bosses.${bossId}.name`)} · {t("babel.phase", { n: babel.bossPhase + 1 })}
      </div>
      {babel.blackout && (
        <span className="babel-blackout" aria-hidden="true">
          {t("babel.blackoutNow")}
        </span>
      )}
    </>
  );
}

/** Next to the input: congelar (phones), subir (once the goal is reached)
 *  and the silencer's wait */
export function BabelInputActions({
  babel,
  showFreeze,
}: {
  babel: BabelFloorState;
  showFreeze: boolean;
}) {
  const { t } = useTranslation();
  const floor = useBabelStore((s) => s.floor);

  // Silencer: show the wait while it lasts
  const [now, setNow] = useState(Date.now());
  const waiting = babel.cooldownUntil > now;
  useEffect(() => {
    if (babel.cooldownUntil <= Date.now()) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 200);
    const stop = setTimeout(
      () => clearInterval(id),
      babel.cooldownUntil - Date.now() + 250,
    );
    return () => {
      clearInterval(id);
      clearTimeout(stop);
    };
  }, [babel.cooldownUntil]);

  return (
    <>
      {waiting && (
        <span className="babel-wait" role="status">
          {t("babel.wait")} {Math.ceil((babel.cooldownUntil - now) / 1000)}
        </span>
      )}
      {showFreeze && babel.freezes > 0 && (
        <button
          type="button"
          className="btn btn--win babel-freeze-btn"
          onMouseDown={(e) => e.preventDefault()}
          onClick={babel.freeze}
          aria-label={t("babel.freezeLabel", { s: FREEZE_SECONDS, n: babel.freezes })}
          title={t("babel.freezeLabel", { s: FREEZE_SECONDS, n: babel.freezes })}
        >
          <FreezeIcon />
          <span className="babel-count">{babel.freezes}</span>
        </button>
      )}
      {showFreeze && babel.magnifiers > 0 && (
        <button
          type="button"
          className="btn btn--win babel-freeze-btn babel-lupa-btn"
          onMouseDown={(e) => e.preventDefault()}
          onClick={babel.reveal}
          aria-label={t("babel.lupaLabel", { n: babel.magnifiers })}
          title={t("babel.lupaLabel", { n: babel.magnifiers })}
        >
          <BabelGlyph id="magnifier" />
          <span className="babel-count">{babel.magnifiers}</span>
        </button>
      )}
      {babel.canClimb && (
        <button
          type="button"
          className="btn btn--babel babel-climb-btn babel-climb-btn--input"
          onMouseDown={(e) => e.preventDefault()}
          onClick={babel.climb}
        >
          {babel.isBoss
            ? `★ ${t("babel.bossFinish")}`
            : `▲ ${t("babel.climbShort", { floor: Math.min(FLOORS, floor + 1) })}`}
        </button>
      )}
    </>
  );
}

/** Desktop, under the input: how far the goal is, or how to climb */
export function BabelInputHint({ babel }: { babel: BabelFloorState }) {
  const { t } = useTranslation();
  const floor = useBabelStore((s) => s.floor);
  const missing = Math.max(0, babel.goal - babel.points);
  return (
    <small className="babel-input-hint">
      {babel.isBoss && babel.canClimb
        ? t("babel.bossBeatenHint")
        : babel.isBoss
          ? t("babel.toBeatBoss", { n: missing })
          : babel.canClimb
          ? t("babel.climbEnterHint")
          : t("babel.toClimb", { n: missing, floor: Math.min(FLOORS, floor + 1) })}
    </small>
  );
}

/** "Tus cartas" in a window (during a floor) */
export function BabelCardsModal({
  open,
  onClose,
  newCardId,
}: {
  open: boolean;
  onClose: () => void;
  /** Card just picked: tagged NUEVA */
  newCardId?: string | null;
}) {
  const { t } = useTranslation();
  if (!open) return null;
  return createPortal(
    <div className="modal open" onClick={onClose} role="presentation">
      <div
        className="modal__content babel-cards-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t("babel.yourCards")}
      >
        <button
          type="button"
          className="modal__close btn btn--lost btn--xs"
          onClick={onClose}
          aria-label={t("common.close")}
        >
          <img src={closeIcon} alt="" width={16} height={16} />
        </button>
        <h2 className="highlight">{t("babel.yourCards")}</h2>
        <div className="babel-cards-modal__body">
          <BabelOwnedCards split newCardId={newCardId} />
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Room: who uses the cards. The captain gets the button to use them. */
export function BabelCaptainStrip() {
  const { t } = useTranslation();
  const multi = useBabelStore((s) => s.multi);
  const captainId = useBabelStore((s) => s.captainId);
  const freezes = useBabelStore((s) => s.freezes + s.magnifiers);
  const myId = useGameStore((s) => s.playerId);
  const captainName = useCaptainName();
  const [open, setOpen] = useState(false);
  if (!multi) return null;
  const isCaptain = captainId !== null && captainId === myId;
  if (!isCaptain) {
    return (
      <div className="babel-captain babel-captain--other">
        <span aria-hidden="true">★</span>
        {captainName
          ? t("babel.room.captainIs", { name: captainName })
          : t("babel.room.noCaptain")}
        <small>{t("babel.room.captainUses")}</small>
      </div>
    );
  }
  return (
    <div className="babel-captain">
      <span aria-hidden="true">★</span>
      {t("babel.room.youAreCaptain")}
      {freezes > 0 ? (
        <button
          type="button"
          className="btn btn--xs babel-captain__use"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setOpen(true)}
        >
          <span className="babel-captain__cards" aria-hidden="true">
            <i />
            <i />
          </span>
          {t("babel.room.useCards")}
          <span className="babel-count">{freezes}</span>
        </button>
      ) : (
        <small>{t("babel.room.onlyYou")}</small>
      )}
      <BabelPowersSheet open={open} onClose={() => setOpen(false)} />
    </div>
  );
}

/** Captain: the cards that are used by hand (today: congelar) */
function BabelPowersSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const freezes = useBabelStore((s) => s.freezes);
  const magnifiers = useBabelStore((s) => s.magnifiers);
  const lives = useBabelStore((s) => s.lives);
  if (!open) return null;
  return createPortal(
    <div className="modal open babel-sheet-backdrop" onClick={onClose} role="presentation">
      <div
        className="babel-sheet"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t("babel.room.useCards")}
      >
        <div className="babel-sheet__head">
          <span>★ {t("babel.room.useCards")}</span>
          <button
            type="button"
            className="modal__close btn btn--lost btn--xs"
            onClick={onClose}
            aria-label={t("common.close")}
          >
            <img src={closeIcon} alt="" width={16} height={16} />
          </button>
        </div>
        <small className="babel-sheet__note">{t("babel.room.sheetNote")}</small>
        <div className="babel-sheet__row">
          <span className="babel-sheet__icon babel-sheet__icon--freeze" aria-hidden="true">
            <FreezeIcon />
          </span>
          <span className="babel-sheet__text">
            <b>
              {t("babel.shop.items.freeze.name")} <em>×{freezes}</em>
            </b>
            <small>{t("babel.room.freezeDesc", { s: FREEZE_SECONDS })}</small>
          </span>
          <button
            type="button"
            className="btn btn--win btn--sm"
            disabled={freezes <= 0}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              sendBabelAction({ type: "freeze" });
              if (freezes <= 1 && magnifiers <= 0) onClose();
            }}
          >
            {t("babel.room.use")}
          </button>
        </div>
        {magnifiers > 0 && (
          <div className="babel-sheet__row">
            <span className="babel-sheet__icon babel-sheet__icon--freeze" aria-hidden="true">
              <BabelGlyph id="magnifier" />
            </span>
            <span className="babel-sheet__text">
              <b>
                {t("babel.shop.items.magnifier.name")} <em>×{magnifiers}</em>
              </b>
              <small>{t("babel.shop.items.magnifier.desc")}</small>
            </span>
            <button
              type="button"
              className="btn btn--win btn--sm"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                sendBabelAction({ type: "reveal" });
                if (magnifiers <= 1 && freezes <= 0) onClose();
              }}
            >
              {t("babel.room.use")}
            </button>
          </div>
        )}
        {lives > 0 && (
          <div className="babel-sheet__row">
            <span className="babel-sheet__icon" aria-hidden="true">
              <HeartIcon />
            </span>
            <span className="babel-sheet__text">
              <b>
                {t("babel.shop.items.extraLife.name")} <em>×{lives}</em>
              </b>
              <small>{t("babel.room.lifeDesc")}</small>
            </span>
            <span className="babel-sheet__auto">{t("babel.room.auto")}</span>
          </div>
        )}
        <small className="babel-sheet__foot">{t("babel.room.passiveNote")}</small>
      </div>
    </div>,
    document.body,
  );
}
