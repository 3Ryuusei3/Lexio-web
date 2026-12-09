import { useTranslation } from "react-i18next";

import type { Language } from "../i18n/config";

/** Each language by its own name (readable whatever the interface's) */
const OPTIONS: { key: Language; label: string }[] = [
  { key: "es", label: "ESPAÑOL" },
  { key: "en", label: "ENGLISH" },
];

/**
 * Creating a room: the language its words are in (dictionary, letters,
 * points). It starts as the player's own; whoever joins keeps reading the
 * texts in theirs. Small, beside the main-screen switch (same line): the
 * two names stacked, the label on top.
 */
export default function RoomLanguagePicker({
  value,
  onChange,
  row = false,
}: {
  value: Language;
  onChange: (lang: Language) => void;
  /** A whole row: the label on the left, both names on the right (alone) */
  row?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div
      className={`room-lang-picker ${row ? "room-lang-picker--row" : ""}`}
      role="radiogroup" aria-label={t("gameStart.roomLanguage")}>
      <span className="room-lang-picker__label">{t("gameStart.roomLanguage")}</span>
      <div className="room-lang-picker__options">
        {OPTIONS.map((o) => (
          <button
            key={o.key}
            type="button"
            role="radio"
            lang={o.key}
            aria-checked={value === o.key}
            className={`room-lang-picker__option ${value === o.key ? "is-active" : ""}`}
            onClick={() => onChange(o.key)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
