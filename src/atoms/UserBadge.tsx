import { useTranslation } from "react-i18next";

import userIcon from "../assets/user.svg";
import useAuthStore from "../store/useAuthStore";
import useGameStore from "../store/useGameStore";
import VerifiedBadge from "./VerifiedBadge";

/**
 * Player button (icon + name, check mark with an account), in the corner
 * opposite the sound one: opens «¿QUIÉN JUEGA?» / the profile.
 */
export default function UserBadge() {
  const { t } = useTranslation();
  const { playerName, setNameModalOpen } = useGameStore();
  const isAccount = useAuthStore((s) => s.status === "account");
  const label = playerName
    ? `${t("gameStart.editName")}: ${playerName}`
    : t("gameStart.editName");

  return (
    <button
      type="button"
      className="user-control btn btn--sta btn--xs"
      onClick={() => setNameModalOpen(true)}
      aria-label={label}
      title={label}
    >
      {/* With an account the check takes the person icon's place */}
      {isAccount ? (
        <VerifiedBadge className="user-control__check" />
      ) : (
        <img src={userIcon} alt="" />
      )}
      <span className="user-control__name">
        {playerName || t("gameStart.yourName")}
      </span>
    </button>
  );
}
