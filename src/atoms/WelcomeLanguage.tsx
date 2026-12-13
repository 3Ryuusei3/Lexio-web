import { useState } from "react";
import { useTranslation } from "react-i18next";

import { ICONS } from "../utils/faIcons";
import LanguageModal from "./LanguageModal";

/** The first visit's header, left corner: the language (where the name
 *  button goes once there is a player) */
export default function WelcomeLanguage() {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const globe = ICONS.globe;
  return (
    <>
      <button
        type="button"
        className="user-control btn btn--sta btn--xs welcome-language"
        onClick={() => setOpen(true)}
        aria-label={t("welcome.langTitle")}
        title={t("welcome.langTitle")}
      >
        <svg viewBox={`0 0 ${globe.w} ${globe.h}`} aria-hidden="true">
          <path fill="currentColor" d={globe.d} />
        </svg>
        <span className="user-control__name">{i18n.language === "en" ? "ENGLISH" : "ESPAÑOL"}</span>
      </button>
      {open && <LanguageModal onClose={() => setOpen(false)} />}
    </>
  );
}
