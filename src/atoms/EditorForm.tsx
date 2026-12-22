import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import useMobileLayout from "../hooks/useMobileLayout";
import useUserSubview from "../store/useUserSubview";

/**
 * Editing who plays (the account's profile, a clan): the name, its icon and
 * its colours in one screen with one SAVE, always in sight. Inside "Mi
 * usuario" on phones, its buttons take the bottom menu's place; on desktop
 * only the drawings scroll.
 */
export default function EditorForm({
  id,
  inSection,
  canSave,
  onSave,
  onCancel,
  error,
  children,
}: {
  id: string;
  /** Inside "Mi usuario" (not in a window) */
  inSection: boolean;
  canSave: boolean;
  onSave: () => void;
  onCancel: () => void;
  /** What went wrong, already drawn (null: nothing) */
  error: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const inBar = useMobileLayout() && inSection;
  useEffect(() => {
    useUserSubview.getState().setEditing(inBar);
    return () => useUserSubview.getState().setEditing(false);
  }, [inBar]);
  // Phones: the error may be under the bar or out of the screen
  const errorRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error && inBar) errorRef.current?.scrollIntoView({ block: "center" });
  }, [error, inBar]);
  const main = document.querySelector("main");

  // (out of the form when in the bar: `form` ties them)
  const actions = (
    <>
      <button type="button" className="btn btn--ghost btn--sm" onClick={onCancel}>
        {t("common.cancel")}
      </button>
      <button
        type="submit"
        form={id}
        className="btn btn--sm access-modal__grow"
        disabled={!canSave}
      >
        {t("common.save")}
      </button>
    </>
  );

  return (
    <form
      id={id}
      className="access-modal__form icon-editor profile-editor"
      onSubmit={(e) => {
        e.preventDefault();
        if (canSave) onSave();
      }}
    >
      {children}
      <div ref={errorRef}>{error}</div>
      {inBar && main ? (
        createPortal(<div className="screen-actions profile-editor__actions">{actions}</div>, main)
      ) : (
        <div className="access-modal__row access-modal__row--even profile-editor__actions">
          {actions}
        </div>
      )}
    </form>
  );
}
