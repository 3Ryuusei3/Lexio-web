import { useEffect, useState, type ReactNode } from "react";
import { Trans, useTranslation } from "react-i18next";

import type { GameModeId } from "../modes/types";
import { respondFriend } from "../services/friends";
import type { Notice } from "../services/notifications";
import useFriendsStore from "../store/useFriendsStore";
import useNoticesStore from "../store/useNoticesStore";
import useMobileLayout from "../hooks/useMobileLayout";
import { Icon } from "./AccessModal";
import { UserIconOr } from "./UserIcon";
import BabelPanel from "./BabelPanel";
import ClanEmblem from "./ClanEmblem";
import { MODE_SYMBOL } from "./modeSymbols";
import SegmentedTabs from "./SegmentedTabs";
import { showToast } from "./Toast";

/** "AHORA", "HACE 5 MIN", "HACE 2 H", "AYER", "HACE 3 DÍAS" */
export function useTimeAgo() {
  const { t } = useTranslation();
  return (iso: string | null) => {
    if (!iso) return "";
    const min = Math.max(
      0,
      Math.round((Date.now() - new Date(iso).getTime()) / 60000),
    );
    if (min < 1) return t("time.now");
    if (min < 60) return t("time.minutes", { count: min });
    const h = Math.round(min / 60);
    if (h < 24) return t("time.hours", { count: h });
    const d = Math.round(h / 24);
    return d === 1 ? t("time.yesterday") : t("time.days", { count: d });
  };
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * "Mi usuario" › AVISOS: invites to rooms (join while the room is open),
 * friend requests (accept / reject) and accepted requests. Seen once shown.
 * Current (something to do, or just arrived) and past (the rest): desktop
 * as tabs, phones one panel under the other.
 */
export default function NoticesView() {
  const { t, i18n } = useTranslation();
  const ago = useTimeAgo();
  const { notices, dismiss, requestJoin, markAllRead } = useNoticesStore();
  const friends = useFriendsStore((s) => s.friends);
  const [busy, setBusy] = useState<number | null>(null);
  const isMobile = useMobileLayout();
  const [tab, setTab] = useState<"current" | "past">("current");

  // Shown: all seen (the red count goes)
  useEffect(() => {
    const id = setTimeout(() => void markAllRead(), 1200);
    return () => {
      clearTimeout(id);
      void useNoticesStore.getState().markAllRead();
    };
  }, [markAllRead]);

  if (notices === null) return null;
  if (notices.length === 0)
    return <p className="friends-empty">{t("notices.none")}</p>;

  const pendingRequest = (n: Notice) =>
    n.kind === "friend_request" &&
    !!friends?.some((f) => f.user_id === n.actor_id && f.status === "incoming");
  // Current: an open invite, a request to answer, or under a day old
  const isCurrent = (n: Notice) =>
    n.kind === "room_invite"
      ? !!n.open
      : n.kind === "friend_request"
        ? pendingRequest(n)
        : Date.now() - new Date(n.created_at).getTime() < DAY_MS;
  const current = notices.filter(isCurrent);
  const past = notices.filter((n) => !isCurrent(n));

  const answer = async (n: Notice, accept: boolean) => {
    if (!n.actor_id || busy) return;
    setBusy(n.id);
    try {
      await respondFriend(n.actor_id, accept);
      if (accept)
        showToast(
          t("friends.nowFriends", { name: n.actor_name }),
          "success",
          2500,
        );
      await Promise.all([
        useNoticesStore.getState().load(),
        useFriendsStore.getState().load(),
      ]);
    } catch {
      showToast(t("friends.errors.generic"), "error", 2500);
    } finally {
      setBusy(null);
    }
  };

  const list = (items: Notice[], empty: string): ReactNode =>
    items.length === 0 ? (
      <p className="friends-empty">{empty}</p>
    ) : (
      <ul className="notice-list">
        {items.map((n) => {
          const name = n.actor_name ?? "?";
          const mode = (n.game_mode ?? "infinite") as GameModeId;
          const tone =
            n.kind === "room_invite"
              ? `mode-${mode}`
              : n.kind === "friend_request"
                ? "friend"
                : "ok";
          const pending = pendingRequest(n);
          const expired = n.kind === "room_invite" && !n.open;

          const icon =
            n.kind === "room_invite" ? (
              n.clan ? (
                <ClanEmblem
                  emblem={n.clan.emblem}
                  color={n.clan.color}
                  ink={n.clan.ink}
                  size="sm"
                />
              ) : (
                MODE_SYMBOL[mode]
              )
            ) : n.kind === "friend_request" ? (
              <UserIconOr userId={n.actor_id} fallback={<Icon name="user" />} />
            ) : (
              <UserIconOr userId={n.actor_id} fallback={<Icon name="check" />} />
            );

          const title =
            n.kind === "room_invite" ? (
              <Trans
                i18nKey={n.clan ? "notices.clanInvite" : "notices.invite"}
                values={{ name, clan: n.clan?.name, mode: t(`modes.${mode}`) }}
                components={{ b: <b />, m: <b className="notice__mode" /> }}
              />
            ) : (
              <Trans
                i18nKey={
                  n.kind === "friend_request"
                    ? "notices.friendRequest"
                    : "notices.friendAccepted"
                }
                values={{ name }}
                components={{ b: <b /> }}
              />
            );

          const meta = [
            n.kind === "room_invite" && n.room_code
              ? t("notices.room", { code: n.room_code })
              : null,
            n.kind === "room_invite" && !expired && n.players
              ? t("notices.players", { count: n.players })
              : null,
            // A room in another language: say so before joining
            n.kind === "room_invite" && n.language && n.language !== i18n.language
              ? t(`notices.roomLanguage.${n.language}`)
              : null,
            ago(n.created_at),
            expired ? t("notices.expired") : null,
          ]
            .filter(Boolean)
            .join(" · ");

          return (
            <li
              key={n.id}
              className={`notice notice--${tone} ${n.read ? "is-read" : ""} ${expired ? "is-expired" : ""}`}
            >
              <span className="notice__icon" aria-hidden="true">
                {icon}
              </span>
              <span className="notice__body">
                <span className="notice__title">{title}</span>
                <span className="notice__meta">{meta}</span>
              </span>
              <span className="notice__actions">
                {n.kind === "room_invite" && !expired && n.room_code && (
                  <button
                    type="button"
                    className="btn btn--xs"
                    onClick={() => requestJoin(n.room_code)}
                  >
                    {t("notices.join")}
                  </button>
                )}
                {pending && (
                  <button
                    type="button"
                    className="btn btn--xs btn--win"
                    disabled={busy === n.id}
                    onClick={() => void answer(n, true)}
                  >
                    {t("friends.accept")}
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn--xs btn--ghost friends-x"
                  disabled={busy === n.id}
                  aria-label={
                    pending ? t("friends.reject") : t("notices.dismiss")
                  }
                  title={pending ? t("friends.reject") : t("notices.dismiss")}
                  onClick={() =>
                    pending ? void answer(n, false) : void dismiss(n.id)
                  }
                >
                  ✕
                </button>
              </span>
            </li>
          );
        })}
      </ul>
    );

  const currentList = list(current, t("notices.noCurrent"));
  const pastList = list(past, t("notices.noPast"));
  const unreadNow = current.filter((n) => !n.read).length;

  return isMobile ? (
    <div className="notices">
      <BabelPanel
        label={t("notices.current", { count: current.length })}
        className="access-modal__panel"
      >
        {currentList}
      </BabelPanel>
      {past.length > 0 && (
        <BabelPanel
          label={t("notices.past", { count: past.length })}
          className="access-modal__panel notices-past"
        >
          {pastList}
        </BabelPanel>
      )}
    </div>
  ) : (
    <div className="notices">
      <SegmentedTabs
        size="sm"
        className="w100 friends-tabs notices-tabs"
        tabs={[
          {
            key: "current",
            label: t("notices.tabs.current"),
            badge: unreadNow || current.length,
            className: `notices-tabs__current ${unreadNow ? "is-alert" : ""}`,
          },
          {
            key: "past",
            label: t("notices.tabs.past"),
            badge: past.length,
            className: "notices-tabs__past",
          },
        ]}
        active={tab}
        onChange={setTab}
      />
      <BabelPanel
        className={`access-modal__panel friends-panel ${tab === "past" ? "notices-past" : ""}`}
      >
        {tab === "current" ? currentList : pastList}
      </BabelPanel>
    </div>
  );
}
