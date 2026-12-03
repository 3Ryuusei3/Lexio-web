import { useTranslation } from "react-i18next";

/**
 * Phones held sideways: the game is played upright (the keyboard would take
 * the whole screen), so a notice covers everything until the phone turns.
 * Shown by CSS only (landscape and short); tablets keep playing.
 */
export default function RotateNotice() {
  const { t } = useTranslation();
  return (
    <div className="rotate-notice" role="alert" aria-live="polite">
      <svg className="rotate-notice__phone" viewBox="0 0 64 64" aria-hidden="true">
        <rect x="18" y="6" width="28" height="52" rx="6" />
        <path d="M28 51h8" />
      </svg>
      <p className="rotate-notice__title">{t("rotate.title")}</p>
      <p className="rotate-notice__desc">{t("rotate.desc")}</p>
    </div>
  );
}
