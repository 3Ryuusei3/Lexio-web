import useAuthStore from "../store/useAuthStore";
import useGameStore from "../store/useGameStore";
import { isValidPlayerName } from "../utils";
import useNameStatus from "./useNameStatus";

/**
 * Whether the player can play: an account with its name, or a guest whose
 * name is valid and doesn't belong to an account. While the session loads,
 * a valid saved name is enough (the server checks again when saving).
 */
export default function usePlayerReady() {
  const status = useAuthStore((s) => s.status);
  const playerName = useGameStore((s) => s.playerName);
  const isGuest = status === "guest";
  const { status: nameStatus } = useNameStatus(playerName, isGuest);

  if (status === "account") return { ready: true, guestNameTaken: false };
  if (status === "needsName") return { ready: false, guestNameTaken: false };
  const guestNameTaken = isGuest && nameStatus === "taken";
  return {
    ready: isValidPlayerName(playerName) && !guestNameTaken,
    guestNameTaken,
  };
}
