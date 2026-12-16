import { useTranslation } from "react-i18next";

import SegmentedTabs from "./SegmentedTabs";
import useAuthStore from "../store/useAuthStore";
import type { Language } from "../i18n/config";
import { useWordLanguage } from "../i18n/playLanguage";
import { setBackgroundStill, useBackgroundMotion } from "../utils/backgroundMotion";
import { canChooseKeyboard, setKeyboardChoice, useKeyboardChoice, type KeyboardChoice } from "../utils/ownKeyboard";

/** Each language by its own name (someone who can't read the current one
 *  still finds theirs) */
const TABS: { key: Language; label: string }[] = [
  { key: "es", label: "ESPAÑOL" },
  { key: "en", label: "ENGLISH" },
];

/**
 * "Mi usuario" > AJUSTES: the interface's language and the words' one, each
 * with what it changes. The words follow the interface unless picked apart
 * (picking the interface's again makes them follow it). Below, the
 * background's dots: moving or still, and on phones the keyboard: LEXIO's
 * or the device's (this device only).
 */
export default function LanguageSection() {
  const { t, i18n } = useTranslation();
  const setLanguage = useAuthStore((s) => s.setLanguage);
  const setWordLanguage = useAuthStore((s) => s.setWordLanguage);
  const ui: Language = i18n.language === "en" ? "en" : "es";
  const picked = useWordLanguage();
  const words = picked ?? ui;
  const name = (l: Language) => t(`user.lang.names.${l}`);
  const still = useBackgroundMotion((s) => s.still);
  const motionTabs: { key: "moving" | "still"; label: string }[] = [
    { key: "moving", label: t("user.settings.bgMoving") },
    { key: "still", label: t("user.settings.bgStill") },
  ];
  const keyboard = useKeyboardChoice((s) => s.choice);
  const keyboardTabs: { key: KeyboardChoice; label: string }[] = [
    { key: "lexio", label: t("user.settings.kbLexio") },
    { key: "device", label: t("user.settings.kbDevice") },
  ];

  return (
    <div className="language-section">
      <section className="language-section__block">
        <h3 className="language-section__title">{t("user.lang.uiTitle")}</h3>
        <p className="language-section__hint">{t("user.lang.uiHint")}</p>
        <SegmentedTabs className="w100" tabs={TABS} active={ui} onChange={(l) => void setLanguage(l)} />
      </section>
      <section className="language-section__block">
        <h3 className="language-section__title">{t("user.lang.wordsTitle")}</h3>
        <p className="language-section__hint">{t("user.lang.wordsHint")}</p>
        <SegmentedTabs
          className="w100"
          tabs={TABS}
          active={words}
          onChange={(l) => setWordLanguage(l === ui ? null : l)}
        />
        {words !== ui && (
          <p className="language-section__mixed">
            {t("user.lang.mixed", { ui: name(ui), words: name(words) })}
          </p>
        )}
      </section>
      <ul className="language-section__notes">
        <li>{t("user.lang.rooms")}</li>
        {words === "en" && <li>{t("user.lang.noDaily")}</li>}
      </ul>
      <section className="language-section__block">
        <h3 className="language-section__title">{t("user.settings.bgTitle")}</h3>
        <p className="language-section__hint">{t("user.settings.bgHint")}</p>
        <SegmentedTabs
          className="w100"
          tabs={motionTabs}
          active={still ? "still" : "moving"}
          onChange={(k) => setBackgroundStill(k === "still")}
        />
      </section>
      {canChooseKeyboard() && (
        <section className="language-section__block">
          <h3 className="language-section__title">{t("user.settings.kbTitle")}</h3>
          <p className="language-section__hint">{t("user.settings.kbHint")}</p>
          <SegmentedTabs className="w100" tabs={keyboardTabs} active={keyboard} onChange={setKeyboardChoice} />
        </section>
      )}
    </div>
  );
}
