import { useTranslation } from "react-i18next";

import { getLanguageConstants } from "../constant";
import type { ClanColor } from "../services/clans";
import useAuthStore from "../store/useAuthStore";
import useGameStore from "../store/useGameStore";
import { ClanGlyph } from "./ClanEmblem";
import VerifiedBadge from "./VerifiedBadge";

/**
 * The player as a board tile: the name's first letter with its points (or the
 * account's icon on a tile of its colour), and the account's check on the
 * corner (like the header button). preview: an icon being picked.
 */
export default function PlayerTile({
  size = "md",
  preview,
}: {
  size?: "sm" | "md" | "lg";
  preview?: { icon: string | null; color: ClanColor };
}) {
  const { i18n } = useTranslation();
  const playerName = useGameStore((s) => s.playerName);
  const isAccount = useAuthStore((s) => s.status === "account");
  const profile = useAuthStore((s) => s.profile);
  const icon = preview ? preview.icon : isAccount ? (profile?.icon ?? null) : null;
  const color = preview ? preview.color : (profile?.icon_color ?? "yellow");
  const letter = (playerName.trim()[0] ?? "?").toUpperCase();
  const { POINTS_PER_LETTER } = getLanguageConstants(i18n.language);
  const points = (POINTS_PER_LETTER as Record<string, number>)[letter.toLowerCase()];
  if (icon) {
    return (
      <span
        className={`player-tile player-tile--${size} player-tile--icon clan-tone--${color}`}
        aria-hidden="true"
      >
        <ClanGlyph emblem={icon} />
        {isAccount && <VerifiedBadge className="player-tile__check" />}
      </span>
    );
  }
  return (
    <span className={`player-tile player-tile--${size}`} aria-hidden="true">
      {letter}
      {points ? <span className="player-tile__points">{points}</span> : null}
      {isAccount && <VerifiedBadge className="player-tile__check" />}
    </span>
  );
}
