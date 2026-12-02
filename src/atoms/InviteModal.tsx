import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import closeIcon from "../assets/close.svg";
import {
  getInviteTargets,
  inviteToRoom,
  type InviteTargets,
} from "../services/notifications";
import BabelPanel from "./BabelPanel";
import ClanEmblem from "./ClanEmblem";
import PresenceDot, { usePresenceText } from "./PresenceDot";
import { showToast } from "./Toast";
import { UserMark } from "./UserIcon";

/**
 * A room's "INVITAR AMIGOS": pick friends and clans; they get a notice (and
 * a toast if they have the game open). Those playing can't be invited.
 */
export default function InviteModal({
  code,
  onClose,
}: {
  code: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const presenceText = usePresenceText();
  const [targets, setTargets] = useState<InviteTargets | null>(null);
  const [failed, setFailed] = useState(false);
  const [users, setUsers] = useState<Set<string>>(new Set());
  const [clans, setClans] = useState<Set<string>>(new Set());
  const [sending, setSending] = useState(false);

  useEffect(() => {
    getInviteTargets(code)
      .then(setTargets)
      .catch(() => setFailed(true));
  }, [code]);

  const toggle = (set: Set<string>, id: string, save: (s: Set<string>) => void) => {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    save(next);
  };

  const send = async () => {
    if (sending || (!users.size && !clans.size)) return;
    setSending(true);
    try {
      const res = await inviteToRoom(code, [...users], [...clans]);
      if (res.sent > 0) showToast(t("invite.sent", { count: res.sent }), "success", 2500);
      if (res.busy.length)
        showToast(t("invite.busy", { names: res.busy.join(", ") }), "warning", 4000);
      if (!res.sent && !res.busy.length) showToast(t("invite.nobody"), "info", 2500);
      onClose();
    } catch {
      showToast(t("invite.error"), "error", 3000);
    } finally {
      setSending(false);
    }
  };

  const count = users.size + clans.size;
  const empty = targets && !targets.friends.length && !targets.clans.length;

  return createPortal(
    <div className="modal open" onClick={onClose} role="presentation">
      <div
        className="modal__content player-name-modal access-modal invite-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t("invite.title")}
      >
        <button
          type="button"
          className="modal__close btn btn--lost btn--xs"
          onClick={onClose}
          aria-label={t("common.close")}
        >
          <img src={closeIcon} alt="close" width={16} height={16} />
        </button>
        <div className="access-modal__header">
          <h2>{t("invite.title")}</h2>
          <p className="access-modal__subtitle">{t("invite.subtitle", { code })}</p>
        </div>

        {failed ? (
          <p className="friends-empty">{t("invite.error")}</p>
        ) : !targets ? null : empty ? (
          <p className="friends-empty">{t("invite.empty")}</p>
        ) : (
          <>
            {targets.clans.length > 0 && (
              <BabelPanel label={t("invite.clans")} tone="orange" className="access-modal__panel">
                <ul className="pick-list">
                  {targets.clans.map((c) => {
                    const busy = c.available === 0;
                    const on = clans.has(c.id);
                    return (
                      <li key={c.id}>
                        <button
                          type="button"
                          className={`pick ${on ? "is-on" : ""} ${busy ? "is-busy" : ""}`}
                          disabled={busy}
                          aria-pressed={on}
                          onClick={() => toggle(clans, c.id, setClans)}
                        >
                          <ClanEmblem emblem={c.emblem} color={c.color} ink={c.ink} size="sm" />
                          <span className="pick__name">{c.name}</span>
                          {!busy && (
                            <span className="pick__state">
                              {t("invite.members", { count: c.available })}
                            </span>
                          )}
                          {busy ? (
                            <span className="pick__busy">{t("invite.unavailable")}</span>
                          ) : (
                            <span className="pick__check" aria-hidden="true">
                              {on ? "✓" : ""}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </BabelPanel>
            )}
            {targets.friends.length > 0 && (
              <BabelPanel label={t("invite.friends")} tone="cyan" className="access-modal__panel">
                <ul className="pick-list">
                  {targets.friends.map((f) => {
                    const busy = f.presence.state === "playing";
                    const off = busy || f.in_room;
                    const on = users.has(f.user_id);
                    return (
                      <li key={f.user_id}>
                        <button
                          type="button"
                          className={`pick ${on ? "is-on" : ""} ${off ? "is-busy" : ""}`}
                          disabled={off}
                          aria-pressed={on}
                          onClick={() => toggle(users, f.user_id, setUsers)}
                        >
                          <PresenceDot presence={f.presence} />
                          <span className="pick__name">
                            {f.name}
                            <UserMark userId={f.user_id} name={f.name} />
                          </span>
                          <span className={`pick__state presence-text--${f.presence.state}`}>
                            {f.in_room ? "" : presenceText(f.presence)}
                          </span>
                          {off ? (
                            <span className="pick__busy">
                              {f.in_room ? t("invite.inRoom") : t("invite.playing")}
                            </span>
                          ) : (
                            <span className="pick__check" aria-hidden="true">
                              {on ? "✓" : ""}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </BabelPanel>
            )}
          </>
        )}

        <button
          type="button"
          className="btn w100"
          disabled={!count || sending}
          onClick={() => void send()}
        >
          {count ? t("invite.send", { count }) : t("invite.pick")}
        </button>
      </div>
    </div>,
    document.body,
  );
}
