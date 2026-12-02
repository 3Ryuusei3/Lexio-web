import { useTranslation } from "react-i18next";

import { loadLanguage } from "../i18n/config";

export default function LanguageSelector() {
  const { i18n } = useTranslation();

  const toggleLanguage = () => {
    const newLanguage = i18n.language === "es" ? "en" : "es";
    void loadLanguage(newLanguage);
  };

  const currentLanguage = i18n.language || "es";

  return (
    <div className="language-selector">
      <button
        onClick={toggleLanguage}
        className="btn btn--sta btn--xs language-toggle"
      >
        {currentLanguage === "es" ? "ES" : "EN"}
      </button>
    </div>
  );
}
