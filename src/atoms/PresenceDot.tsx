import { useTranslation } from "react-i18next";

import type { Presence } from "../services/notifications";
import { useTimeAgo } from "./NoticesView";

/** Green: online; orange: playing; grey: away */
export default function PresenceDot({ presence }: { presence?: Presence }) {
  const state = presence?.state ?? "offline";
  return <span className={`presence-mark presence-mark--${state}`} aria-hidden="true" />;
}

/** "EN LÍNEA", "JUGANDO BABEL", "HACE 2 H" (or nothing, never seen) */
export function usePresenceText() {
  const { t } = useTranslation();
  const ago = useTimeAgo();
  return (p?: Presence) => {
    if (!p) return "";
    if (p.state === "online") return t("presence.online");
    if (p.state === "playing")
      return p.mode
        ? t("presence.playingMode", { mode: t(`modes.${p.mode}`, { defaultValue: p.mode }) })
        : t("presence.playing");
    return p.seen_at ? ago(p.seen_at) : "";
  };
}
