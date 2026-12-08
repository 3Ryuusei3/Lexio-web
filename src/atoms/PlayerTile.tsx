
import { getLanguageConstants } from "../constant";
import type { InkColor, UserColor } from "../services/clans";
import useAuthStore from "../store/useAuthStore";
import useGameStore from "../store/useGameStore";
import { ClanGlyph } from "./ClanEmblem";
import { iconLetter } from "./userIconLetter";
import VerifiedBadge from "./VerifiedBadge";
import { usePlayLanguage } from "../i18n/playLanguage";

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
  preview?: { icon: string | null; color: UserColor; ink: InkColor };
}) {
  const playLanguage = usePlayLanguage();
  const playerName = useGameStore((s) => s.playerName);
  const isAccount = useAuthStore((s) => s.status === "account");
  const profile = useAuthStore((s) => s.profile);
  const icon = preview ? preview.icon : isAccount ? (profile?.icon ?? null) : null;
  const color = preview ? preview.color : (profile?.icon_color ?? "yellow");
  const ink = preview ? preview.ink : (profile?.icon_ink ?? "ink");
  // A letter icon is a board tile of its colour (letter and points)
  const chosenLetter = iconLetter(icon);
  const letter = chosenLetter ?? (playerName.trim()[0] ?? "?").toUpperCase();
  const { POINTS_PER_LETTER } = getLanguageConstants(playLanguage);
  const points = (POINTS_PER_LETTER as Record<string, number>)[letter.toLowerCase()];
  if (icon && !chosenLetter) {
    return (
      <span
        className={`player-tile player-tile--${size} player-tile--icon clan-tone--${color} icon-ink--${ink}`}
        aria-hidden="true"
      >
        <ClanGlyph emblem={icon} />
        {isAccount && <VerifiedBadge className="player-tile__check" />}
      </span>
    );
  }
  return (
    <span
      className={`player-tile player-tile--${size} ${chosenLetter ? `player-tile--icon clan-tone--${color} icon-ink--${ink}` : ""}`}
      aria-hidden="true"
    >
      {letter}
      {points ? <span className="player-tile__points">{points}</span> : null}
      {isAccount && <VerifiedBadge className="player-tile__check" />}
    </span>
  );
}
