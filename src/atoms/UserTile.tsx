import { useTranslation } from "react-i18next";

import useGameStore from "../store/useGameStore";
import { useUnreadCount } from "../store/useNoticesStore";
import PlayerTile from "./PlayerTile";
import useMobileLayout from "../hooks/useMobileLayout";

/** Home: the player's tile, "Mi usuario" (opens the section) */
function UserTile() {
  const { t } = useTranslation();
  const setUserOpen = useGameStore((s) => s.setUserOpen);
  const incoming = useUnreadCount();
  const isMobile = useMobileLayout();
  return (
    <button
      type="button"
      className="mode-tile user-tile"
      onClick={() => setUserOpen(true)}
    >
      <PlayerTile />
      {incoming > 0 && (
        <span
          className="count-bubble user-tile__bubble"
          aria-label={t("friends.incoming", { count: incoming })}
        >
          {incoming}
        </span>
      )}
      <span className="mode-tile__body">
        <span className="mode-tile__name">{t("user.title")}</span>
        <span className="mode-tile__desc">
          {isMobile ? t("user.descShort") : t("user.desc")}
        </span>
      </span>
      <span className="mode-tile__chevron" aria-hidden="true">
        ›
      </span>
    </button>
  );
}

export default UserTile;
