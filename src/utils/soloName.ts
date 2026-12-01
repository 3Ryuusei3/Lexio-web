import useAuthStore from "../store/useAuthStore";
import useClanStore from "../store/useClanStore";
import useGameStore from "../store/useGameStore";

/**
 * Name a solo game is saved with: the player's, or the clan picked in
 * "PLAY AS" (accounts only; the server checks the membership again and
 * saves it with the player's name otherwise).
 */
export function soloPlayName(): string {
  return pickSoloName(
    useGameStore.getState(),
    useAuthStore.getState().status === "account",
    useClanStore.getState().clans,
  );
}

function pickSoloName(
  { playerName, soloClan }: { playerName: string; soloClan: string },
  isAccount: boolean,
  clans: { name: string }[] | null,
): string {
  if (!soloClan || !isAccount) return playerName;
  // Clans loaded and that one isn't there any more (left / kicked)
  if (clans && !clans.some((c) => c.name === soloClan)) return playerName;
  return soloClan;
}
