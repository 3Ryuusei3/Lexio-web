import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import type { Language } from "../i18n/config";
import useAuthStore from "../store/useAuthStore";
import NameTiles from "./NameTiles";

// Each language says hello in its own tiles (and its own points)
const OPTIONS: { lang: Language; word: string; name: string }[] = [
  { lang: "es", word: "HOLA", name: "ESPAÑOL" },
  { lang: "en", word: "HELLO", name: "ENGLISH" },
];

/**
 * The language to play in: asked on the first visit (the welcome), and from
 * its language chip afterwards. Closing it without picking keeps the
 * current one (and doesn't ask again).
 */
export default function LanguageModal({ onClose }: { onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const setLanguage = useAuthStore((s) => s.setLanguage);
  const current = i18n.language === "en" ? "en" : "es";

  const pick = (lang: Language) => {
    void setLanguage(lang);
    onClose();
  };

  return createPortal(
    <div className="modal open" onClick={() => pick(current)} role="presentation">
      <div
        className="modal__content language-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t("welcome.langTitle")}
      >
        <div className="language-modal__head">
          <h2 className="won">{t("welcome.langTitle")}</h2>
          <p className="language-modal__other">{t("welcome.langOther")}</p>
        </div>
        <div className="language-modal__options">
          {OPTIONS.map(({ lang, word, name }) => (
            <button
              key={lang}
              type="button"
              lang={lang}
              className={`language-modal__option ${lang === current ? "is-current" : ""}`}
              onClick={() => pick(lang)}
            >
              <NameTiles name={word} size="sm" language={lang} />
              <span className="language-modal__name">{name}</span>
            </button>
          ))}
        </div>
        <p className="language-modal__hint">{t("welcome.langHint")}</p>
      </div>
    </div>,
    document.body,
  );
}
