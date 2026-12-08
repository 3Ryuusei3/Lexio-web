import { useTranslation } from "react-i18next";

import SegmentedTabs from "./SegmentedTabs";
import useAuthStore from "../store/useAuthStore";
import type { Language } from "../i18n/config";

/** Each language by its own name (someone who can't read the current one
 *  still finds theirs) */
const TABS: { key: Language; label: string }[] = [
  { key: "es", label: "ESPAÑOL" },
  { key: "en", label: "ENGLISH" },
];

/** "Mi usuario" (and creating an account): the player's language. Saved on
 *  the device and, with an account, in its profile */
export default function LanguageSelector() {
  const { t, i18n } = useTranslation();
  const setLanguage = useAuthStore((s) => s.setLanguage);
  const active: Language = i18n.language === "en" ? "en" : "es";

  return (
    // (laid out like the account form's fields)
    <div className="access-field language-picker">
      <span className="access-field__label">{t("user.language")}</span>
      <SegmentedTabs
        className="w100"
        tabs={TABS}
        active={active}
        onChange={(lang) => void setLanguage(lang)}
      />
    </div>
  );
}
