import { useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

import useGameStore from "../store/useGameStore";
import useGameFields from "../store/useGameFields";
import { isInRoom, leaveToHome } from "../utils/leaveToHome";
import { canSurrender, surrender } from "../utils/surrender";
import { canPauseGame, canPauseLater, pauseGame } from "../utils/savedGame";
import { showToast } from "./Toast";
import useAuthStore from "../store/useAuthStore";
import closeIcon from "../assets/close.svg";
import GameSound from "./GameSound";
import { useRoomJoinable } from "./RoomCodeButton";
import { isOnline } from "../utils/online";
import useMobileLayout from "../hooks/useMobileLayout";

/**
 * Confirmation before going back to the start screen (back button or the
 * browser's back). Says clearly when it means leaving a room.
 */
export default function ExitConfirmModal() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const {
    exitConfirmOpen,
    setExitConfirmOpen,
    role,
    roomCode,
    mode,
  } = useGameFields(
    "exitConfirmOpen",
    "setExitConfirmOpen",
    "role",
    "roomCode",
    "mode",
  );
  const isMobile = useMobileLayout();
  // Saving goes to the database: one tap at a time
  const [pausing, setPausing] = useState(false);
  const isAccount = useAuthStore((s) => s.status) === "account";
  const joinable = useRoomJoinable();

  if (!exitConfirmOpen) return null;

  const inRoom = isInRoom();
  const close = () => setExitConfirmOpen(false);

  // Solo game in progress: give up (saved) or quit (not saved)
  const withSave = !inRoom && canSurrender();
  // Solo, between rounds: it can also be put aside to go on later
  const withPause = !inRoom && canPauseGame();
  // …and when it can't yet (mid-level, mid-floor, mid-pick): shown off,
  // saying what's missing
  const pauseLater = !inRoom && !withPause && canPauseLater();
  const laterHint =
    useGameStore.getState().gameMode === "babel"
      ? mode === "game" || mode === "loading"
        ? t("game.pauseLaterFloor")
        : t("game.pauseLaterPick")
      : t("game.pauseLaterLevel");
  // The daily challenge counts once: leaving it is giving it up, with what
  // it has (if not, it would be a way to see the board and start again)
  const onlySave = withSave && useGameStore.getState().gameMode === "daily";
  const withChoices = withSave || withPause || pauseLater;

  const title = inRoom
    ? t("game.leaveRoomTitle")
    : withChoices
      ? t("game.exitGameTitle")
      : t("game.exitConfirmTitle");
  const text = withPause
    ? withSave
      ? t("game.exitPauseText")
      : t("game.exitPauseNoSaveText")
    : withSave
    ? t(onlySave ? "game.exitDailyText" : "game.exitGameText")
    : !inRoom
      ? t("game.exitConfirmText")
      : !joinable
        ? t("game.leaveRoomOver", { code: roomCode })
        : role === "host"
        ? t("game.leaveRoomHost", { code: roomCode })
        : t("game.leaveRoomPlayer", { code: roomCode });
  const confirm = inRoom ? t("game.leaveRoomButton") : t("game.exit");

  return createPortal(
    <div className="modal open" onClick={close} role="presentation">
      <div
        className="modal__content back-home-modal"
        onClick={(e) => e.stopPropagation()}
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
      >
        <button
          type="button"
          className="modal__close btn btn--lost btn--xs"
          onClick={close}
          aria-label={t("common.close")}
        >
          <img src={closeIcon} alt="" width={16} height={16} />
        </button>
        {/* Phones in a game: the sound lives here (the clock opens this),
            not by the field */}
        {isMobile && mode === "game" && <GameSound className="back-home-modal__sound" />}
        <div className="v-section gap-2xs">
          <h2 className="won">{title}</h2>
          <p className="modal__text">{text}</p>
        </div>
        {withChoices ? (
          <div className="v-section gap-sm w100">
            {withPause && (
              <div className="h-section w100 back-home-modal__choices">
                <button
                  type="button"
                  className="btn btn--win"
                  disabled={pausing}
                  onClick={async () => {
                    setPausing(true);
                    const result = await pauseGame(navigate);
                    setPausing(false);
                    if (result === "taken") showToast(t("savedGame.taken"), "warning", 6000);
                    if (result === "error")
                      showToast(t(isOnline() ? "savedGame.saveError" : "offline.saveNeedsConnection"), "error");
                  }}
                >
                  {t("game.pause")}
                  {/* (a guest's only on this device; an account's anywhere) */}
                  <small>{t(isAccount ? "game.pauseHint" : "game.pauseHintGuest")}</small>
                </button>
              </div>
            )}
            {pauseLater && (
              <div className="h-section w100 back-home-modal__choices">
                <button type="button" className="btn btn--win back-home-modal__pause-off" disabled>
                  {t("game.pause")}
                  <small>{laterHint}</small>
                </button>
              </div>
            )}
            <div className="h-section gap-xs w100 back-home-modal__choices">
              {withSave && (
                <button type="button" className="btn" onClick={surrender}>
                  {t("game.surrender")}
                  <small>{t("game.surrenderHint")}</small>
                </button>
              )}
              {!onlySave && (
                <button
                  type="button"
                  className="btn btn--lose"
                  onClick={() => leaveToHome(navigate)}
                >
                  {t("game.abandon")}
                  <small>{t("game.abandonHint")}</small>
                </button>
              )}
            </div>
            <button
              type="button"
              className="btn btn--sm btn--ghost mx-auto back-home-modal__cancel"
              onClick={close}
            >
              {t("common.cancel")}
            </button>
          </div>
        ) : (
          <div className="h-section gap-xs w100">
            <button type="button" className="btn btn--sta" onClick={close}>
              {t("common.cancel")}
            </button>
            <button
              type="button"
              className="btn btn--lose"
              onClick={() => leaveToHome(navigate)}
            >
              {confirm}
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
