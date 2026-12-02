import { useEffect } from "react";
import { useTranslation } from "react-i18next";

import useAuthStore from "../store/useAuthStore";
import useClanStore from "../store/useClanStore";
import useGameStore from "../store/useGameStore";
import ClanEmblem from "./ClanEmblem";
import { UserMark } from "./UserIcon";

/**
 * Solo game: who it's saved as. An account with clans can play as one of
 * them (a group on one screen); the ranking then shows the clan. Nothing
 * for guests or accounts without clans.
 */
export default function PlayAsPicker() {
  const { t } = useTranslation();
  const isAccount = useAuthStore((s) => s.status === "account");
  const myUserId = useAuthStore((s) => s.profile?.id);
  const playerName = useGameStore((s) => s.playerName);
  const soloClan = useGameStore((s) => s.soloClan);
  const setSoloClan = useGameStore((s) => s.setSoloClan);
  const { clans, load } = useClanStore();

  useEffect(() => {
    if (isAccount) void load();
  }, [isAccount, load]);

  // A remembered clan the account isn't in any more: back to the player
  useEffect(() => {
    if (soloClan && clans && !clans.some((c) => c.name === soloClan)) setSoloClan("");
  }, [soloClan, clans, setSoloClan]);

  if (!isAccount || !clans || clans.length === 0) return null;
  return (
    <div className="play-as">
      <span className="play-as__label">{t("clans.playAs")}</span>
      <div className="group-clans">
        <button
          type="button"
          className={`group-clans__chip group-clans__chip--me ${!soloClan ? "is-active" : ""}`}
          aria-pressed={!soloClan}
          onClick={() => setSoloClan("")}
        >
          <UserMark userId={myUserId} name={playerName} className="play-as__me" />
          {playerName}
        </button>
        {clans.map((c) => (
          <button
            key={c.id}
            type="button"
            className={`group-clans__chip ${soloClan === c.name ? "is-active" : ""}`}
            aria-pressed={soloClan === c.name}
            onClick={() => setSoloClan(c.name)}
          >
            <ClanEmblem emblem={c.emblem} color={c.color} ink={c.ink} size="sm" />
            {c.name}
          </button>
        ))}
      </div>
    </div>
  );
}
