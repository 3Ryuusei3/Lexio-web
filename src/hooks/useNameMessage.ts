import { useTranslation } from "react-i18next";

import type { NameStatus } from "../services/auth";
import { isValidPlayerName } from "../utils";

export type Tone = "ok" | "bad" | "muted";

/** Text and color of a name's state, for a guest or a new account */
export default function useNameMessage(
  name: string,
  status: NameStatus | null,
  checking: boolean,
  forAccount: boolean,
): { message: string; tone: Tone; usable: boolean } {
  const { t } = useTranslation();
  if (!name) return { message: "", tone: "muted", usable: false };
  if (!isValidPlayerName(name))
    return { message: t("gameStart.nameError"), tone: "bad", usable: false };
  if (checking || status === null)
    // Offline / not checked: let it through, the server checks again
    return {
      message: checking ? t("auth.status.checking") : "",
      tone: "muted",
      usable: !checking,
    };
  switch (status) {
    case "free":
      return { message: t("auth.status.free"), tone: "ok", usable: true };
    case "mine":
      return { message: t("auth.status.mine"), tone: "ok", usable: true };
    case "taken":
      return {
        message: forAccount ? t("auth.status.takenAccount") : t("auth.status.taken"),
        tone: "bad",
        usable: false,
      };
    case "reserved":
      return {
        message: t("auth.status.reserved"),
        tone: "bad",
        // Old guests may keep it; new accounts can't take it
        usable: !forAccount,
      };
    default:
      return { message: t("gameStart.nameError"), tone: "bad", usable: false };
  }
}

