import { useState } from "react";
import { useTranslation } from "react-i18next";

import { hasSavedLanguage } from "../i18n/config";
import { signInWithGoogle } from "../services/auth";
import useGameStore from "../store/useGameStore";
import useNameStatus from "../hooks/useNameStatus";
import useNameMessage from "../hooks/useNameMessage";
import { ICONS } from "../utils/faIcons";
import { GoogleLogo, NameField } from "./AccessModal";
import BabelPanel from "./BabelPanel";
import LanguageModal from "./LanguageModal";
import NameTiles from "./NameTiles";
import { showToast } from "./Toast";

/**
 * The home the first time (no player yet): the game itself asks. The name
 * shows up as board tiles while it's typed, and
 * JUGAR starts as a guest. Keeping the name with an account is a small
 * panel under it (create / Google / sign in open the access modal on that
 * part). The language is asked first (never picked on this device yet),
 * and its chip at the bottom changes it.
 */
export default function HomeWelcome() {
  const { t, i18n } = useTranslation();
  const openAccess = useGameStore((s) => s.openAccess);
  const setPlayerName = useGameStore((s) => s.setPlayerName);
  const [languageOpen, setLanguageOpen] = useState(() => !hasSavedLanguage());
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const { status, checking } = useNameStatus(draft);
  const { message, tone, usable } = useNameMessage(draft, status, checking, false);

  const play = () => {
    if (usable) setPlayerName(draft);
  };

  const google = async () => {
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch {
      showToast(t("auth.errors.generic"), "error");
      setBusy(false);
    }
  };

  const globe = ICONS.globe;

  return (
    <div className="home-welcome">
      <p className="home-welcome__lead">{t("welcome.lead")}</p>

      {/* The name as the board's tiles (an empty board until it's typed) */}
      <NameTiles name={draft} worth />

      {/* (access-modal: the account form's field and disabled-button look) */}
      <form
        className="access-modal home-welcome__form"
        onSubmit={(e) => {
          e.preventDefault();
          play();
        }}
      >
        <h2 className="home-welcome__title">{t("welcome.askName")}</h2>
        <div className="home-welcome__row">
          <NameField
            id="welcome-name"
            label=""
            value={draft}
            onChange={setDraft}
            message={draft ? message : ""}
            tone={tone}
            autoFocus
          />
          <button type="submit" className="btn home-welcome__play" disabled={!usable}>
            {t("common.play")}
          </button>
        </div>
      </form>

      {/* Keeping the name: an account, in a small panel of its own */}
      <BabelPanel label={t("welcome.keepTitle")} className="home-welcome__account">
        <p className="home-welcome__keep">{t("welcome.keepName")}</p>
        <div className="home-welcome__account-actions">
          <button type="button" className="btn btn--sm" onClick={() => openAccess("create")}>
            {t("auth.create")}
          </button>
          <button
            type="button"
            className="btn btn--sm btn--cream home-welcome__google"
            onClick={google}
            disabled={busy}
            aria-label={t("welcome.google")}
            title={t("welcome.google")}
          >
            <GoogleLogo />
            <span>GOOGLE</span>
          </button>
          <button type="button" className="btn btn--sm btn--ghost" onClick={() => openAccess("signin")}>
            {t("welcome.signIn")}
          </button>
        </div>
      </BabelPanel>

      {/* The language: asked first, changed here */}
      <button
        type="button"
        className="btn btn--xs btn--ghost home-welcome__language"
        onClick={() => setLanguageOpen(true)}
        aria-label={t("welcome.langTitle")}
        title={t("welcome.langTitle")}
      >
        <svg viewBox={`0 0 ${globe.w} ${globe.h}`} aria-hidden="true">
          <path fill="currentColor" d={globe.d} />
        </svg>
        {i18n.language === "en" ? "ENGLISH" : "ESPAÑOL"}
      </button>
      {languageOpen && <LanguageModal onClose={() => setLanguageOpen(false)} />}
    </div>
  );
}
