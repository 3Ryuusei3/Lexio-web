import { useTranslation } from "react-i18next";

import userIcon from "../assets/user.svg";
import useAuthStore from "../store/useAuthStore";
import useGameStore from "../store/useGameStore";
import { useIncomingCount } from "../store/useFriendsStore";
import usePlayerReady from "../hooks/usePlayerReady";
import VerifiedBadge from "./VerifiedBadge";

/**
 * Player button (icon + name, check mark with an account), in the corner
 * opposite the sound one: opens "Mi usuario" (or «¿QUIÉN JUEGA?» while
 * there's no player yet).
 */
export default function UserBadge() {
  const { t } = useTranslation();
  const { playerName, setNameModalOpen, setUserOpen } = useGameStore();
  // With a player: "Mi usuario"; still none: «¿QUIÉN JUEGA?»
  const { ready } = usePlayerReady();
  const isAccount = useAuthStore((s) => s.status === "account");
  // Friend requests waiting: a bubble on the button
  const incoming = useIncomingCount();
  const label = playerName
    ? `${t("gameStart.editName")}: ${playerName}`
    : t("gameStart.editName");

  return (
    <button
      type="button"
      className="user-control btn btn--sta btn--xs"
      onClick={() => (ready ? setUserOpen(true) : setNameModalOpen(true))}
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
      {incoming > 0 && <span className="count-bubble user-control__bubble">{incoming}</span>}
    </button>
  );
}
