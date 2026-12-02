import { useTranslation } from "react-i18next";

import { useUserIcon } from "../store/useUserIcons";
import type { InkColor, UserColor } from "../services/clans";
import { ClanGlyph } from "./ClanEmblem";
import { iconLetter } from "./userIconLetter";

/**
 * A player's icon: the same drawings and colours as the clans (or a letter),
 * but on a square, tilted tile (like the board's letters); a clan's is a
 * circle. xs: inline, next to a name (as big as the text).
 */
export default function UserIcon({
  icon,
  color,
  ink = "ink",
  size = "sm",
  className = "",
  label,
}: {
  icon: string;
  color: UserColor;
  ink?: InkColor;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
  /** Read out (otherwise hidden: the name next to it says who) */
  label?: string;
}) {
  const letter = iconLetter(icon);
  return (
    <span
      className={`user-icon user-icon--${size} clan-tone--${color} icon-ink--${ink} ${letter ? "user-icon--letter" : ""} ${className}`}
      {...(label ? { role: "img", "aria-label": label, title: label } : { "aria-hidden": true })}
    >
      {letter ? <span className="user-icon__letter">{letter}</span> : <ClanGlyph emblem={icon} />}
    </span>
  );
}

/** The tile of an account without an icon: its initial (cream, like the
 *  board's letters) */
export function UserLetter({
  name,
  size = "xs",
  className = "",
  label,
}: {
  name: string;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
  label?: string;
}) {
  return (
    <span
      className={`user-icon user-icon--${size} user-icon--letter clan-tone--cream ${className}`}
      {...(label ? { role: "img", "aria-label": label, title: label } : { "aria-hidden": true })}
    >
      <span className="user-icon__letter">{(name.trim()[0] ?? "?").toUpperCase()}</span>
    </span>
  );
}

/**
 * After an account's name: its tile, with its icon or its initial. Only
 * accounts have one (it says the game was played with an account: no check
 * needed); a guest's name goes alone.
 */
export function UserMark({
  userId,
  name,
  className = "",
}: {
  userId: string | null | undefined;
  name: string;
  className?: string;
}) {
  const { t } = useTranslation();
  const icon = useUserIcon(userId);
  return icon ? (
    <UserIcon
      icon={icon.icon}
      color={icon.color}
      ink={icon.ink}
      size="xs"
      className={`user-mark ${className}`}
      label={t("auth.verified")}
    />
  ) : (
    <UserLetter name={name} className={`user-mark ${className}`} label={t("auth.verified")} />
  );
}

/** An account's icon in a fixed size, or what goes there while it has none */
export function UserIconOr({
  userId,
  size = "sm",
  fallback,
}: {
  userId: string | null | undefined;
  size?: "xs" | "sm" | "md" | "lg";
  fallback: React.ReactNode;
}) {
  const icon = useUserIcon(userId);
  return icon ? (
    <UserIcon icon={icon.icon} color={icon.color} ink={icon.ink} size={size} />
  ) : (
    <>{fallback}</>
  );
}
