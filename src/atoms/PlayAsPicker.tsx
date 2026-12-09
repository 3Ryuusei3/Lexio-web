import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import useAuthStore from "../store/useAuthStore";
import useClanStore from "../store/useClanStore";
import useGameStore from "../store/useGameStore";
import ClanEmblem from "./ClanEmblem";
import { UserMark } from "./UserIcon";
import closeIcon from "../assets/close.svg";

/**
 * Solo game: who it's saved as. An account with clans can play as one of
 * them (a group on one screen); the ranking then shows the clan. A small box
 * with the one picked, beside `aside` (the words' language), that opens a
 * window with the choices. Without clans (or guests): `alone` only.
 */
export default function PlayAsPicker({
  aside,
  alone,
}: {
  /** Shown on its right when there are clans */
  aside?: ReactNode;
  /** Shown instead when there's nothing to pick */
  alone?: ReactNode;
}) {
  const { t } = useTranslation();
  const isAccount = useAuthStore((s) => s.status === "account");
  const myUserId = useAuthStore((s) => s.profile?.id);
  const playerName = useGameStore((s) => s.playerName);
  const soloClan = useGameStore((s) => s.soloClan);
  const setSoloClan = useGameStore((s) => s.setSoloClan);
  const { clans, load } = useClanStore();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (isAccount) void load();
  }, [isAccount, load]);

  // A remembered clan the account isn't in any more: back to the player
  useEffect(() => {
    if (soloClan && clans && !clans.some((c) => c.name === soloClan)) setSoloClan("");
  }, [soloClan, clans, setSoloClan]);

  if (!isAccount || !clans || clans.length === 0) return <>{alone}</>;
  const clan = clans.find((c) => c.name === soloClan);
  const me = <UserMark userId={myUserId} name={playerName} className="play-as__me" />;
  const pick = (name: string) => {
    setSoloClan(name);
    setOpen(false);
  };

  return (
    <div className="room-create-line">
      <button type="button" className="play-as-box" onClick={() => setOpen(true)}>
        <span className="play-as-box__label">{t("clans.playAs")}</span>
        <span className="play-as-box__who">
          {clan ? (
            <ClanEmblem emblem={clan.emblem} color={clan.color} ink={clan.ink} size="sm" />
          ) : (
            me
          )}
          <span className="play-as-box__name">{clan ? clan.name : playerName}</span>
          <span className="play-as-box__caret" aria-hidden="true">
            ▾
          </span>
        </span>
      </button>
      {aside}
      {open &&
        createPortal(
          <div className="modal open" onClick={() => setOpen(false)} role="presentation">
            <div
              className="modal__content play-as-modal"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-label={t("clans.playAs")}
            >
              <button
                type="button"
                className="modal__close btn btn--lost btn--xs"
                onClick={() => setOpen(false)}
                aria-label={t("common.close")}
              >
                <img src={closeIcon} alt="" width={16} height={16} />
              </button>
              <h2 className="modal__title">{t("clans.playAs")}</h2>
              <div className="play-as">
                <div className="group-clans">
                  <button
                    type="button"
                    className={`group-clans__chip group-clans__chip--me ${!soloClan ? "is-active" : ""}`}
                    aria-pressed={!soloClan}
                    onClick={() => pick("")}
                  >
                    {me}
                    {playerName}
                  </button>
                  {clans.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className={`group-clans__chip ${soloClan === c.name ? "is-active" : ""}`}
                      aria-pressed={soloClan === c.name}
                      onClick={() => pick(c.name)}
                    >
                      <ClanEmblem emblem={c.emblem} color={c.color} ink={c.ink} size="sm" />
                      {c.name}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
