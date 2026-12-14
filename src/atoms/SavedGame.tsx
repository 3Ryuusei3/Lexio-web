import { useState } from "react";
import { computeEffects } from "../modes/babel/cards";
import { runPoints } from "../modes/babel/economy";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import closeIcon from "../assets/close.svg";
import { showToast } from "./Toast";
import { primeMobileKeyboard } from "../utils/mobileKeyboard";
import {
  discardSavedGame,
  resumeSavedGame,
  surrenderSavedGame,
  useSavedGame,
  type PausableMode,
  type SavedGame,
  type TakeResult,
} from "../utils/savedGame";
import useAuthStore from "../store/useAuthStore";

/** Its points as the game showed them (BABEL: its floors × its multiplier,
 *  as on its screens) */
const savedPoints = (saved: SavedGame) => {
  const b = saved.babel;
  if (saved.gameMode !== "babel") return Math.round(saved.game.totalPoints);
  if (!b) return 0;
  try {
    return Math.round(runPoints(b.results ?? [], computeEffects(b.cards ?? [])));
  } catch {
    return Math.round(b.totalPoints ?? 0);
  }
};

/** NIVEL 7 / PISO 4 (BABEL: the floor that comes next) */
function useWhere(saved: SavedGame): { label: string; value: number } {
  const { t } = useTranslation();
  return saved.gameMode === "babel"
    ? { label: t("savedGame.floorLabel"), value: (saved.babel?.floor ?? 0) + 1 }
    : { label: t("common.level"), value: saved.game.level };
}

/** When it was put aside ("HACE 2 H") */
function useSavedAgo(savedAt: number): string {
  const { t } = useTranslation();
  const min = Math.floor((Date.now() - savedAt) / 60000);
  if (min < 1) return t("time.now");
  if (min < 60) return t("time.minutes", { count: min });
  const h = Math.floor(min / 60);
  if (h < 24) return t("time.hours", { count: h });
  const d = Math.floor(h / 24);
  return d === 1 ? t("time.yesterday") : t("time.days", { count: d });
}

/** What went wrong taking a saved game, said in a toast */
function useTakeToast() {
  const { t } = useTranslation();
  return (result: TakeResult) => {
    if (result === "gone") showToast(t("savedGame.gone"), "warning");
    if (result === "error") showToast(t("savedGame.error"), "error");
  };
}

/** CONTINUAR (one tap at a time: it goes to the database) */
export function useResumeSavedGame() {
  const [busy, setBusy] = useState(false);
  const toast = useTakeToast();
  const resume = async (mode: PausableMode) => {
    if (busy) return;
    // Same tap opens the keyboard on iOS for the next round
    primeMobileKeyboard();
    setBusy(true);
    const result = await resumeSavedGame(mode);
    setBusy(false);
    toast(result);
  };
  return { busy, resume };
}

/** A saved game can be given up to the ranking only with something to save */
const canSurrender = (saved: SavedGame) => saved.gameMode === "babel" || saved.game.totalPoints > 0;

/**
 * A mode's menu, SOLO, with a game of that mode saved: the game in one box
 * instead of the difficulties; the menu's buttons are ABANDONAR (asks how:
 * SavedGameEndModal) and CONTINUAR.
 */
export function SavedGamePanel({ saved }: { saved: SavedGame }) {
  const { t, i18n } = useTranslation();
  const where = useWhere(saved);
  const ago = useSavedAgo(saved.savedAt);
  const guest = useAuthStore((s) => s.status) !== "account";
  return (
    <div className={`saved-panel saved-panel--${saved.gameMode}`}>
      <strong className="saved-panel__title">{t("savedGame.title")}</strong>
      <dl className="saved-panel__figures">
        <div>
          <dt>{t("savedGame.difficulty")}</dt>
          {/* (its colour, as its button in the menu; as big as it fits) */}
          <dd className={`saved-panel__difficulty saved-panel__difficulty--${saved.gameDifficulty}`}>
            {t(`difficulties.${saved.gameDifficulty}`)}
          </dd>
        </div>
        <div>
          <dt>{where.label}</dt>
          <dd className="saved-panel__level">{where.value}</dd>
        </div>
        <div>
          <dt>{t("common.points")}</dt>
          <dd className="saved-panel__points">
            {new Intl.NumberFormat(i18n.language).format(savedPoints(saved))}
          </dd>
        </div>
        <div>
          <dt>{t("savedGame.savedLabel")}</dt>
          <dd className="saved-panel__ago">{ago}</dd>
        </div>
      </dl>
      {guest && <p className="saved-panel__note">{t("savedGame.guestNote")}</p>}
    </div>
  );
}

/**
 * ABANDONAR: how — its score to the ranking (GUARDAR Y ABANDONAR,
 * then the end screen) or dropped (ABANDONAR). Either way it's no longer
 * saved.
 */
export function SavedGameEndModal({
  mode,
  open,
  onClose,
}: {
  mode: PausableMode | null;
  open: boolean;
  onClose: () => void;
}) {
  const saved = useSavedGame(mode);
  if (!open || !saved) return null;
  return <EndWindow saved={saved} onClose={onClose} />;
}

function EndWindow({ saved, onClose }: { saved: SavedGame; onClose: () => void }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const toast = useTakeToast();
  const mode = saved.gameMode;
  const withScore = canSurrender(saved);

  const end = async (surrender: boolean) => {
    if (busy) return;
    setBusy(true);
    const result = surrender ? await surrenderSavedGame(mode) : await discardSavedGame(mode);
    setBusy(false);
    onClose();
    toast(result);
  };

  return createPortal(
    <div className="modal open" onClick={onClose} role="presentation">
      <div
        className="modal__content back-home-modal"
        onClick={(e) => e.stopPropagation()}
        role="alertdialog"
        aria-modal="true"
        aria-label={t("savedGame.endTitle")}
      >
        <button
          type="button"
          className="modal__close btn btn--lost btn--xs"
          onClick={onClose}
          aria-label={t("common.close")}
        >
          <img src={closeIcon} alt="" width={16} height={16} />
        </button>
        <div className="v-section gap-2xs">
          <h2 className="won">{t("savedGame.endTitle")}</h2>
          {/* (the game itself is on the panel behind) */}
          <p className="modal__text">{t("savedGame.endText")}</p>
        </div>
        <div className="v-section gap-sm w100">
          <div className="h-section gap-xs w100 back-home-modal__choices">
            {withScore && (
              <button type="button" className="btn" disabled={busy} onClick={() => void end(true)}>
                {t("savedGame.surrender")}
              </button>
            )}
            <button
              type="button"
              className="btn btn--lose"
              disabled={busy}
              onClick={() => void end(false)}
            >
              {t("game.abandon")}
            </button>
          </div>
          <button
            type="button"
            className="btn btn--sm btn--ghost mx-auto back-home-modal__cancel"
            onClick={onClose}
          >
            {t("common.cancel")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
