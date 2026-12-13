import { useState } from "react";
import { useTranslation } from "react-i18next";

import { hasSavedLanguage } from "../i18n/config";
import useGameStore from "../store/useGameStore";
import useNameStatus from "../hooks/useNameStatus";
import useNameMessage from "../hooks/useNameMessage";
import useMobileLayout from "../hooks/useMobileLayout";
import { NameField } from "./AccessModal";
import LanguageModal from "./LanguageModal";
import NameTiles from "./NameTiles";

/**
 * The home the first time (no player yet): the game itself asks. The name
 * shows up as board tiles while it's typed. Two ways in, nothing else:
 * JUGAR COMO INVITADO (with that name, off until one is written) or ENTRAR
 * (an account; from there, creating one). Phones: both stuck to the bottom,
 * the whole width. The language is asked first (never picked on this device
 * yet); the header changes it (WelcomeLanguage).
 */
export default function HomeWelcome() {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const openAccess = useGameStore((s) => s.openAccess);
  const setPlayerName = useGameStore((s) => s.setPlayerName);
  const [languageOpen, setLanguageOpen] = useState(() => !hasSavedLanguage());
  const [draft, setDraft] = useState("");
  const { status, checking } = useNameStatus(draft);
  const { message, tone, usable } = useNameMessage(draft, status, checking, false);

  const play = () => {
    if (usable) setPlayerName(draft);
  };

  const actions = (
    <div className={`home-welcome__actions ${isMobile ? "screen-actions" : ""}`}>
      <button type="submit" form="welcome-form" className="btn btn--cream w100" disabled={!usable}>
        {t("welcome.playGuest")}
      </button>
      <button type="button" className="btn w100" onClick={() => openAccess("signin")}>
        {t("welcome.signIn")}
      </button>
    </div>
  );

  return (
    <div className="home-welcome">
      <h2 className="home-welcome__title">{t("welcome.askName")}</h2>

      {/* The name as the board's tiles (an empty board until it's typed) */}
      <NameTiles name={draft} worth />

      {/* (access-modal: the account form's field and disabled-button look) */}
      <form
        id="welcome-form"
        className="access-modal home-welcome__form"
        onSubmit={(e) => {
          e.preventDefault();
          play();
        }}
      >
        <NameField
          id="welcome-name"
          label=""
          value={draft}
          onChange={setDraft}
          message={draft ? message : ""}
          tone={tone}
          autoFocus={!isMobile}
        />
        {!isMobile && actions}
      </form>
      {isMobile && actions}
      {languageOpen && <LanguageModal onClose={() => setLanguageOpen(false)} />}
    </div>
  );
}
