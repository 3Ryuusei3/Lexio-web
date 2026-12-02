import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import { isValidPlayerName, playerNameKey, sanitizePlayerName } from "../utils";
import closeIcon from "../assets/close.svg";
import usersIcon from "../assets/users.svg";
import useNameStatus from "../hooks/useNameStatus";
import useAuthStore from "../store/useAuthStore";
import useClanStore from "../store/useClanStore";
import ClanEmblem from "./ClanEmblem";

interface Props {
  open: boolean;
  initial: string;
  onClose: () => void;
  /** Valid name: create the room with it */
  onConfirm: (name: string) => void;
}

/** Room where everyone plays on their device: the group's name, asked when
 *  creating it (it's what the ranking shows). With an account, its clans can
 *  be picked: the room then belongs to that clan. */
export default function GroupNameModal({ open, initial, onClose, onConfirm }: Props) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState(false);
  const isAccount = useAuthStore((s) => s.status === "account");
  const { clans, load } = useClanStore();
  const { status, checking } = useNameStatus(draft, open);

  useEffect(() => {
    if (open) {
      setDraft(sanitizePlayerName(initial));
      setError(false);
      if (isAccount) void load();
    }
  }, [open, initial, isAccount, load]);
  if (!open) return null;

  const myClans = isAccount ? (clans ?? []) : [];
  const draftKey = playerNameKey(draft);
  const pickedClan = myClans.find((c) => playerNameKey(c.name) === draftKey);
  // An account's or someone else's clan: the server would refuse it
  const taken = status === "taken" && !pickedClan;

  const confirm = () => {
    const name = sanitizePlayerName(draft.trim());
    if (!isValidPlayerName(name)) {
      setError(true);
      return;
    }
    if (taken || checking) return;
    onConfirm(pickedClan ? pickedClan.name : name);
  };

  return createPortal(
    <div className="modal open" onClick={onClose} role="presentation">
      <div
        className="modal__content player-name-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t("gameStart.groupName")}
      >
        <button
          type="button"
          className="modal__close btn btn--lost btn--xs"
          onClick={onClose}
          aria-label={t("common.close")}
        >
          <img src={closeIcon} alt="close" width={16} height={16} />
        </button>
        {pickedClan ? (
          <ClanEmblem emblem={pickedClan.emblem} color={pickedClan.color} ink={pickedClan.ink} size="lg" />
        ) : (
          <span className="player-name-modal__avatar" aria-hidden="true">
            <img src={usersIcon} alt="" />
          </span>
        )}
        <div className="v-section gap-2xs">
          <h2 className="won">{t("gameStart.groupName")}</h2>
          <p className="player-name-modal__hint">{t("gameStart.groupNameHint")}</p>
        </div>
        <div className="v-section gap-xs w100">
          <input
            type="text"
            placeholder={t("gameStart.groupName")}
            value={draft}
            maxLength={12}
            autoFocus
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            onChange={(e) => {
              setError(false);
              setDraft(sanitizePlayerName(e.target.value));
            }}
            onKeyDown={(e) => e.key === "Enter" && confirm()}
          />
          <small className={`txt-center lost ${error || taken ? "" : "op-0"}`}>
            {taken ? t("gameStart.groupNameTaken") : t("gameStart.groupNameError")}
          </small>
        </div>
        {myClans.length > 0 && (
          <div className="v-section gap-xs w100">
            <p className="player-name-modal__hint">{t("clans.groupPick")}</p>
            <div className="group-clans">
              {myClans.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`group-clans__chip ${pickedClan?.id === c.id ? "is-active" : ""}`}
                  onClick={() => {
                    setError(false);
                    setDraft(c.name);
                  }}
                >
                  <ClanEmblem emblem={c.emblem} color={c.color} ink={c.ink} size="sm" />
                  {c.name}
                </button>
              ))}
            </div>
          </div>
        )}
        <button
          type="button"
          className="btn w100"
          onClick={confirm}
          disabled={taken || checking}
        >
          {t("players.createRoom")}
        </button>
      </div>
    </div>,
    document.body,
  );
}
