import { useState } from "react";
import { useTranslation } from "react-i18next";
import { QRCodeSVG } from "qrcode.react";

import useAuthStore from "../store/useAuthStore";
import useGameStore from "../store/useGameStore";
import InviteModal from "./InviteModal";
import { showToast } from "./Toast";

/** QR + room code + inviting friends: the waiting room's, and the window of
 *  RoomCodeButton once the game is on. Anyone in the room can show it. */
export default function RoomInvitePanel() {
  const { t } = useTranslation();
  const roomCode = useGameStore((s) => s.roomCode);
  const inRoom = useGameStore((s) => !!s.roomId && !!s.role);
  const isAccount = useAuthStore((s) => s.status === "account");
  const [inviting, setInviting] = useState(false);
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
      <div className="room-invite__qr">
        <QRCodeSVG
          value={url}
          bgColor="#fff6dc"
          size={256}
          fgColor="#24004a"
          marginSize={2}
          style={{ width: "100%", height: "100%" }}
        />
      </div>
      <button type="button" onClick={copyUrl} className="btn btn--sm btn--win mx-auto">
        {roomCode}
      </button>
      <small className="txt-center unguessed">{t("room.scanToJoin")}</small>
      {/* Accounts in the room: invite friends / clans (a notice each) */}
      {isAccount && inRoom && !!roomCode && (
        <button
          type="button"
          className="btn btn--sm btn--cream mx-auto room-invite__friends"
          onClick={() => setInviting(true)}
        >
          {t("invite.button")}
        </button>
      )}
      {inviting && roomCode && (
        <InviteModal code={roomCode} onClose={() => setInviting(false)} />
      )}
    </div>
  );
}
