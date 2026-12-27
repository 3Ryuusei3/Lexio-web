import { useTranslation } from "react-i18next";

import userIcon from "../assets/user.svg";
import useAuthStore from "../store/useAuthStore";
import useGameFields from "../store/useGameFields";
import { useUnreadCount } from "../store/useNoticesStore";
import usePlayerReady from "../hooks/usePlayerReady";
import UserIcon, { UserLetter } from "./UserIcon";

/**
 * Player button (icon + name, check mark with an account), in the corner
 * opposite the sound one: opens "Mi usuario" (or «¿QUIÉN JUEGA?» while
 * there's no player yet).
 */
export default function UserBadge({
  onClick,
  inert = false,
}: {
  /** In place of opening "Mi usuario" here (a run's welcome: from home) */
  onClick?: () => void;
  /** Just the badge, no action (a room's welcome) */
  inert?: boolean;
} = {}) {
  const { t } = useTranslation();
  const {
    playerName,
    setNameModalOpen,
    setUserOpen,
  } = useGameFields(
    "playerName",
    "setNameModalOpen",
    "setUserOpen",
  );
  // With a player: "Mi usuario"; still none: «¿QUIÉN JUEGA?»
  const { ready } = usePlayerReady();
  const isAccount = useAuthStore((s) => s.status === "account");
  const profile = useAuthStore((s) => s.profile);
  // Notices not seen yet: a bubble on the button
  const incoming = useUnreadCount();
  const label = playerName
    ? `${t("gameStart.editName")}: ${playerName}`
    : t("gameStart.editName");

  return (
    <button
      type="button"
      className={`user-control btn btn--sta btn--xs ${inert ? "is-inert" : ""}`}
      onClick={() => {
        if (inert) return;
        if (onClick) onClick();
        else if (ready) setUserOpen(true);
        else setNameModalOpen(true);
      }}
      tabIndex={inert ? -1 : undefined}
      aria-label={label}
      title={label}
    >
      {/* With an account its tile (icon or initial) takes the person icon's place */}
      {isAccount && profile?.icon ? (
        <UserIcon
          icon={profile.icon}
          color={profile.icon_color ?? "yellow"}
          ink={profile.icon_ink}
          size="xs"
          className="user-control__icon"
        />
      ) : isAccount ? (
        <UserLetter name={playerName} className="user-control__icon" />
      ) : (
        <img src={userIcon} alt="" />
      )}
      <span className="user-control__name">
        {playerName || t("gameStart.yourName")}
      </span>
      {incoming > 0 && <span className="count-bubble user-control__bubble">{incoming}</span>}
    </button>
  );
}
