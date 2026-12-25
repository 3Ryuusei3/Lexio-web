import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import type { GameModeId } from "../modes/types";
import useRejoinStore, { type OpenRoom } from "../store/useRejoinStore";
import closeIcon from "../assets/close.svg";
import { MODE_SYMBOL } from "./modeSymbols";

const modeOf = (room: OpenRoom) => (room.mode ?? "infinite") as GameModeId;

function RoomLines({ room }: { room: OpenRoom }) {
  const { t } = useTranslation();
  const mode = modeOf(room);
  return (
    <>
      <span className="home-row__icon" aria-hidden="true">
        {MODE_SYMBOL[mode]}
      </span>
      <span className="home-row__text">
        <span className="home-row__name">{t(`modes.${mode}`)}</span>
        <span className="home-row__desc">
          {room.code}
          {room.players > 0 && ` · ${t("rejoin.players", { count: room.players })}`}
        </span>
      </span>
    </>
  );
}

/** "You're still in a game, go on?": on the home, once per room */
export function RejoinModal({
  busy,
  onBack,
}: {
  busy: boolean;
  onBack: (room: OpenRoom) => void;
}) {
  const { t } = useTranslation();
  const room = useRejoinStore((s) => s.room);
  const asking = useRejoinStore((s) => s.asking);
  const decline = useRejoinStore((s) => s.decline);
  const close = useRejoinStore((s) => s.close);
  if (!room || !asking) return null;
  const host = room.role === "host";
  const title = t(host ? "rejoin.titleHost" : "rejoin.title");
  return createPortal(
    <div className="modal open" onClick={decline} role="presentation">
      <div
        className="modal__content back-home-modal rejoin-modal"
        onClick={(e) => e.stopPropagation()}
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
      >
        <button
          type="button"
          className="modal__close btn btn--lost btn--xs"
          onClick={decline}
          aria-label={t("common.close")}
        >
          <img src={closeIcon} alt="" width={16} height={16} />
        </button>
        <div className="v-section gap-2xs">
          <h2 className="won">{title}</h2>
          <p className="modal__text">{t(host ? "rejoin.textHost" : "rejoin.text")}</p>
        </div>
        <div className={`rejoin-modal__room home-mode--${modeOf(room)}`}>
          <RoomLines room={room} />
        </div>
        <div className="v-section gap-sm w100">
          <div className="h-section gap-xs w100 back-home-modal__choices">
            <button type="button" className="btn btn--sta" disabled={busy} onClick={decline}>
              {t("rejoin.notNow")}
            </button>
            <button type="button" className="btn btn--win" disabled={busy} onClick={() => onBack(room)}>
              {t(host ? "rejoin.goOn" : "rejoin.back")}
            </button>
          </div>
          {host && (
            <button
              type="button"
              className="btn btn--sm btn--ghost mx-auto back-home-modal__cancel"
              disabled={busy}
              onClick={() => void close()}
            >
              {t("rejoin.closeRoom")}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Phones, SALAS: the room to go back to, while it's open. The host's opens
 *  the window (it can also be closed there) */
export function RejoinRow({
  busy,
  onBack,
}: {
  busy: boolean;
  onBack: (room: OpenRoom) => void;
}) {
  const { t } = useTranslation();
  const room = useRejoinStore((s) => s.room);
  const ask = useRejoinStore((s) => s.ask);
  if (!room) return null;
  return (
    <button
      type="button"
      className={`home-row is-highlight home-mode--${modeOf(room)}`}
      disabled={busy}
      onClick={() => (room.role === "host" ? ask() : onBack(room))}
    >
      <RoomLines room={room} />
      <span className="home-row__action">{t("rejoin.back")}</span>
    </button>
  );
}
