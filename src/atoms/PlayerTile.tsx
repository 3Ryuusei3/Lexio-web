import { useTranslation } from "react-i18next";

import { getLanguageConstants } from "../constant";
import useAuthStore from "../store/useAuthStore";
import useGameStore from "../store/useGameStore";
import VerifiedBadge from "./VerifiedBadge";

/**
 * The player as a board tile: the name's first letter with its points, and
 * the account's check on the corner (like the header button)
 */
export default function PlayerTile({ size = "md" }: { size?: "sm" | "md" }) {
  const { i18n } = useTranslation();
  const playerName = useGameStore((s) => s.playerName);
  const isAccount = useAuthStore((s) => s.status === "account");
  const letter = (playerName.trim()[0] ?? "?").toUpperCase();
  const { POINTS_PER_LETTER } = getLanguageConstants(i18n.language);
  const points = (POINTS_PER_LETTER as Record<string, number>)[letter.toLowerCase()];
  return (
    <span className={`player-tile player-tile--${size}`} aria-hidden="true">
      {letter}
      {points ? <span className="player-tile__points">{points}</span> : null}
      {isAccount && <VerifiedBadge className="player-tile__check" />}
    </span>
  );
}
