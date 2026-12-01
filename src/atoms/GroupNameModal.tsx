import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import { isValidPlayerName, sanitizePlayerName } from "../utils";
import closeIcon from "../assets/close.svg";
import usersIcon from "../assets/users.svg";

interface Props {
  open: boolean;
  initial: string;
  onClose: () => void;
  /** Valid name: create the room with it */
  onConfirm: (name: string) => void;
}

/** Room where everyone plays on their device: the group's name, asked when
 *  creating it (it's what the ranking shows) */
export default function GroupNameModal({ open, initial, onClose, onConfirm }: Props) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (open) {
      setDraft(sanitizePlayerName(initial));
      setError(false);
    }
  }, [open, initial]);
  if (!open) return null;

  const confirm = () => {
    const name = sanitizePlayerName(draft.trim());
    if (!isValidPlayerName(name)) {
      setError(true);
      return;
    }
    onConfirm(name);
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
        <span className="player-name-modal__avatar" aria-hidden="true">
          <img src={usersIcon} alt="" />
        </span>
        <div className="v-section gap-2xs">
          <h2 className="won">{t("gameStart.groupName")}</h2>
          <p className="player-name-modal__hint">{t("gameStart.groupNameHint")}</p>
        </div>
        <div className="v-section gap-xs w100">
          <input
            type="text"
            placeholder={t("gameStart.groupName")}
            value={draft}
            maxLength={10}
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
          <small className={`txt-center lost ${error ? "" : "op-0"}`}>
            {t("gameStart.groupNameError")}
          </small>
        </div>
        <button type="button" className="btn w100" onClick={confirm}>
          {t("players.createRoom")}
        </button>
      </div>
    </div>,
    document.body,
  );
}
