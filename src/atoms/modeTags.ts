import type { GameModeId } from "../modes/types";
import userIcon from "./../assets/user.svg";
import usersIcon from "./../assets/users.svg";

/** Where each mode can be played */
export const MODE_TAGS: Partial<Record<GameModeId, ("solo" | "room")[]>> = {
  arcade: ["solo", "room"],
  infinite: ["solo", "room"],
  babel: ["solo", "room"],
  sprint: ["solo", "room"],
  daily: ["solo"],
  fiesta: ["room"],
};
/** Each tag's icon (same as the solo / room selector) */
export const TAG_ICON = { solo: userIcon, room: usersIcon };
