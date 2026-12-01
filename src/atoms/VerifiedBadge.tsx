import { useTranslation } from "react-i18next";

/** Check mark of the players with an account (rankings, rooms, profile) */
export default function VerifiedBadge({ className = "" }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <span
      className={`verified-badge ${className}`}
      role="img"
      aria-label={t("auth.verified")}
      title={t("auth.verified")}
    >
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path
          d="M3.5 8.5l3 3 6-7"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}
