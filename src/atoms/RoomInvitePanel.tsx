import { useState } from "react";
import { useTranslation } from "react-i18next";
import { QRCodeSVG } from "qrcode.react";

import useMobileLayout from "../hooks/useMobileLayout";
import useAuthStore from "../store/useAuthStore";
import useGameStore from "../store/useGameStore";
import Drawer from "./Drawer";
import InviteModal from "./InviteModal";
import Modal from "./Modal";
import { showToast } from "./Toast";

const RoomQr = ({ url }: { url: string }) => (
  <QRCodeSVG
    value={url}
    bgColor="#fff6dc"
    size={256}
    fgColor="#24004a"
    marginSize={2}
    style={{ width: "100%", height: "100%" }}
  />
);

/** The QR as big as the screen lets it be, to scan it from the sofa: a drawer
 *  on phones, a window on a computer */
function RoomQrWindow({ url, code, onClose }: { url: string; code: string; onClose: () => void }) {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const title = t("room.roomTitle", { code });
  const body = (
    <div className="room-qr">
      <div className="room-qr__code">
        <RoomQr url={url} />
      </div>
      <p className="room-qr__hint">{t("room.scanToJoin")}</p>
    </div>
  );
  return isMobile ? (
    <Drawer title={title} onClose={onClose}>
      {body}
    </Drawer>
  ) : (
    <Modal className="room-qr-modal" label={title} onClose={onClose}>
      <h2 className="highlight">{title}</h2>
      {body}
    </Modal>
  );
}

/** Asking people in: a small QR (a tap makes it big), the code, which copies
 *  the link, and inviting friends. The waiting room's, and the room's window
 *  (RoomCodeButton) once the game is on. Anyone in the room can show it. */
export default function RoomInvitePanel() {
  const { t } = useTranslation();
  const roomCode = useGameStore((s) => s.roomCode);
  const inRoom = useGameStore((s) => !!s.roomId && !!s.role);
  const isAccount = useAuthStore((s) => s.status === "account");
  const [inviting, setInviting] = useState(false);
  const [bigQr, setBigQr] = useState(false);
  const url = `${window.location.origin}/game?id=${roomCode}`;

  const copyUrl = async () => {
    // navigator.clipboard only exists on https / localhost
    try {
      await navigator.clipboard.writeText(url);
      showToast(t("room.linkCopied"), "info", 2000);
    } catch {
      /* nothing to do: the code is on screen */
    }
  };

  return (
    <div className="score__container--box dark room-invite">
      <h2 className="highlight room-invite__title">{t("room.invite")}</h2>
      <button
        type="button"
        className="room-invite__qr"
        onClick={() => setBigQr(true)}
        aria-label={t("room.bigQr")}
        title={t("room.bigQr")}
      >
        <RoomQr url={url} />
        <span className="room-invite__zoom" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" />
          </svg>
        </span>
      </button>
      <div className="room-invite__actions">
        <button
          type="button"
          onClick={copyUrl}
          className="btn btn--win room-invite__code"
          aria-label={`${roomCode}: ${t("room.copyLink")}`}
          title={t("room.copyLink")}
        >
          {roomCode}
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 9h11v11H9zM5 15H4V4h11v1" />
          </svg>
        </button>
        {/* Accounts in the room: invite friends / clans (a notice each) */}
        {isAccount && inRoom && !!roomCode ? (
          <button type="button" className="btn btn--cream" onClick={() => setInviting(true)}>
            {t("invite.button")}
          </button>
        ) : (
          <small className="room-invite__hint">{t("room.scanToJoin")}</small>
        )}
      </div>
      {bigQr && roomCode && <RoomQrWindow url={url} code={roomCode} onClose={() => setBigQr(false)} />}
      {inviting && roomCode && (
        <InviteModal code={roomCode} onClose={() => setInviting(false)} />
      )}
    </div>
  );
}
