import { useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import RoomRankingPanel from "./RoomRankingPanel";
import closeIcon from "../assets/close.svg";
import { useRoomRealtimeStore } from "../realtime/roomRealtime";

/**
 * BABEL room, between floors: the players and their points (last round or
 * the total), in a window. Next to the screen's main button.
 */
export default function BabelPlayersButton() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const count = useRoomRealtimeStore((s) => s.players.length);
  return (
    <>
      <button
        type="button"
        className="btn btn--ghost babel-players-btn"
        onClick={() => setOpen(true)}
      >
        {t("babel.room.players", { n: count })}
      </button>
      {open &&
        createPortal(
          <div className="modal open" onClick={() => setOpen(false)} role="presentation">
            <div
              className="modal__content babel-players-modal"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-label={t("babel.room.players", { n: count })}
            >
              <button
                type="button"
                className="modal__close btn btn--lost btn--xs"
                onClick={() => setOpen(false)}
                aria-label={t("common.close")}
              >
                <img src={closeIcon} alt="" width={16} height={16} />
              </button>
              <h2 className="won">{t("babel.room.players", { n: count })}</h2>
              <RoomRankingPanel />
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
