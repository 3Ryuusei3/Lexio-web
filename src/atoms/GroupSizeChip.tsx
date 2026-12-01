import { useTranslation } from "react-i18next";

/**
 * Rankings: a group game's chip (group icon + how many played). Without the
 * count (games saved before it existed) only the icon.
 */
export default function GroupSizeChip({ count }: { count: number }) {
  const { t } = useTranslation();
  const label = count > 0 ? t("topScores.groupOf", { count }) : t("topScores.groupGame");
  return (
    <span className="group-size-chip" role="img" aria-label={label} title={label}>
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20c0-3.6 2.9-6.5 6.5-6.5s6.5 2.9 6.5 6.5" />
        <path d="M16 4.8a3.5 3.5 0 0 1 0 6.4M18 13.8c2.1.8 3.5 2.9 3.5 5.2" />
      </svg>
      {count > 0 && <span aria-hidden="true">{count}</span>}
    </span>
  );
}
