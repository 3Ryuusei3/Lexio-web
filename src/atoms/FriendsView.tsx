import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  friendErrorKey,
  friendInviteUrl,
  removeFriend,
  requestFriend,
  respondFriend,
  type Friend,
  type FriendErrorKey,
} from "../services/friends";
import useMobileLayout from "../hooks/useMobileLayout";
import useAuthStore from "../store/useAuthStore";
import useFriendsStore, { useIncomingCount } from "../store/useFriendsStore";
import useNoticesStore from "../store/useNoticesStore";
import { Icon } from "./AccessModal";
import BabelPanel from "./BabelPanel";
import SegmentedTabs from "./SegmentedTabs";
import { showToast } from "./Toast";
import PresenceDot, { usePresenceText } from "./PresenceDot";
import { UserMark } from "./UserIcon";

const ShareIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 15V3M7.5 7.5 12 3l4.5 4.5M5 12v8h14v-8" />
  </svg>
);

const UnfriendIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5M16 10h6" />
  </svg>
);

/**
 * "Mi usuario" › AMIGOS: add by name (or by sharing your link), the requests
 * you got (accept / reject), your friends and the requests you sent.
 * Accounts only.
 */
export default function FriendsView() {
  const { t } = useTranslation();
  const isAccount = useAuthStore((s) => s.status === "account");
  const myName = useAuthStore((s) => s.profile?.name ?? "");
  const { friends, invite, setInvite, upsert, remove } = useFriendsStore();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<FriendErrorKey | null>(null);
  // A friend waiting for the second tap to be removed
  const [armed, setArmed] = useState<string | null>(null);
  const isMobile = useMobileLayout();
  const presenceText = usePresenceText();
  // Desktop: the list shown (the requests, while there are some new)
  const [tab, setTab] = useState<"friends" | "incoming" | "outgoing">(
    "friends",
  );
  const touched = useRef(false);
  const incomingCount = useIncomingCount();
  useEffect(() => {
    if (incomingCount > 0 && !touched.current) setTab("incoming");
  }, [incomingCount]);
  useEffect(() => {
    if (isAccount) void useFriendsStore.getState().load();
  }, [isAccount]);

  if (!isAccount) {
    return (
      <div className="friends-guest">
        {/* Like the clans' (guest): its badge, a title and the text */}
        <span className="clan-emblem clan-emblem--lg friends-guest__badge" aria-hidden="true">
          <Icon name="users" />
        </span>
        <div className="access-modal__header">
          <h2>{t("friends.guestTitle")}</h2>
          <p className="access-modal__subtitle">{t("friends.needAccount")}</p>
        </div>
        <button
          type="button"
          className="btn w100"
          // (in "Mi cuenta": its CUENTA tab, with the form)
          onClick={() => useNoticesStore.getState().setAskAccount(true)}
        >
          {t("clans.createAccount")}
        </button>
      </div>
    );
  }

  const run = async (key: string, task: () => Promise<void>) => {
    if (busy) return;
    setBusy(key);
    setError(null);
    try {
      await task();
    } catch (e) {
      setError(friendErrorKey(e));
    } finally {
      setBusy(null);
    }
  };

  const add = (target: string) =>
    run("add", async () => {
      const f = await requestFriend(target);
      upsert(f);
      setName("");
      setInvite(null);
      showToast(
        t(f.status === "friend" ? "friends.nowFriends" : "friends.sent", {
          name: f.name,
        }),
        "success",
        2500,
      );
    });

  const share = async () => {
    const url = friendInviteUrl(myName);
    const text = t("friends.shareText", { name: myName });
    try {
      if (navigator.share) {
        await navigator.share({ title: "LEXIO", text, url });
        return;
      }
    } catch {
      return; // cancelled
    }
    try {
      await navigator.clipboard.writeText(url);
      showToast(t("clans.linkCopied"), "info", 2000);
    } catch {
      /* nothing to copy to */
    }
  };

  const list = friends ?? [];
  const incoming = list.filter((f) => f.status === "incoming");
  const mine = list
    .filter((f) => f.status === "friend")
    // Those around first, then by name
    .sort((a, b) => {
      const away = (f: Friend) =>
        (f.presence?.state ?? "offline") === "offline" ? 1 : 0;
      return away(a) - away(b) || a.name.localeCompare(b.name);
    });
  const outgoing = list.filter((f) => f.status === "outgoing");
  // From a link: someone not yet your friend (nor yourself)
  const inviteKnown = invite
    ? list.find((f) => f.name.toUpperCase() === invite.toUpperCase())
    : undefined;
  const showInvite =
    invite &&
    invite.toUpperCase() !== myName.toUpperCase() &&
    inviteKnown?.status !== "friend" &&
    inviteKnown?.status !== "outgoing";

  const row = (f: Friend, actions: React.ReactNode, state?: string) => (
    <li key={f.user_id} className="friend-row">
      {f.presence && <PresenceDot presence={f.presence} />}
      <span className="friend-row__name">
        {f.name}
        <UserMark userId={f.user_id} name={f.name} />
      </span>
      {state && (
        <span
          className={`friend-row__state presence-text--${f.presence?.state ?? "none"}`}
        >
          {state}
        </span>
      )}
      <span className="friend-row__actions">{actions}</span>
    </li>
  );

  const incomingList = (
    <ul className="friend-list">
      {incoming.map((f) =>
        row(
          f,
          <>
            <button
              type="button"
              className="btn btn--xs btn--win"
              disabled={!!busy}
              onClick={() =>
                run(f.user_id, async () => {
                  const res = await respondFriend(f.user_id, true);
                  if (res) upsert(res);
                  showToast(
                    t("friends.nowFriends", { name: f.name }),
                    "success",
                    2500,
                  );
                })
              }
            >
              {t("friends.accept")}
            </button>
            <button
              type="button"
              className="btn btn--xs btn--ghost friends-x"
              disabled={!!busy}
              aria-label={`${t("friends.reject")}: ${f.name}`}
              title={t("friends.reject")}
              onClick={() =>
                run(f.user_id, async () => {
                  await respondFriend(f.user_id, false);
                  remove(f.user_id);
                })
              }
            >
              ✕
            </button>
          </>,
        ),
      )}
    </ul>
  );
  const friendsList = (
    <>
      {friends === null ? null : mine.length === 0 ? (
        <p className="friends-empty">{t("friends.none")}</p>
      ) : (
        <ul className="friend-list friend-list--grid">
          {mine.map((f) => {
            const isArmed = armed === f.user_id;
            const label = isArmed
              ? t("friends.removeSure", { name: f.name })
              : t("friends.remove");
            const room = f.presence?.room;
            return row(
              f,
              <>
                {/* In a room that can be joined: straight in */}
                {room && !isArmed && (
                  <button
                    type="button"
                    className="btn btn--xs friend-row__join"
                    title={t("friends.joinTitle", { name: f.name })}
                    onClick={() => useNoticesStore.getState().requestJoin(room)}
                  >
                    {t("notices.join")}
                  </button>
                )}
                <button
                  type="button"
                  className={`clan-act clan-act--kick ${isArmed ? "is-armed" : ""}`}
                  disabled={!!busy}
                  aria-label={`${label}: ${f.name}`}
                  title={label}
                  onClick={() => {
                    if (!isArmed) {
                      setArmed(f.user_id);
                      return;
                    }
                    void run(f.user_id, async () => {
                      await removeFriend(f.user_id);
                      remove(f.user_id);
                      setArmed(null);
                    });
                  }}
                >
                  <UnfriendIcon />
                </button>
              </>,
              presenceText(f.presence),
            );
          })}
        </ul>
      )}
      {armed && (
        <p className="access-modal__subtitle clan-armed-hint">
          {t("friends.removeHint", {
            name: mine.find((f) => f.user_id === armed)?.name ?? "",
          })}
        </p>
      )}
    </>
  );
  const outgoingList = (
    <ul className="friend-list">
      {outgoing.map((f) =>
        row(
          f,
          <button
            type="button"
            className="btn btn--xs btn--ghost"
            disabled={!!busy}
            onClick={() =>
              run(f.user_id, async () => {
                await removeFriend(f.user_id);
                remove(f.user_id);
              })
            }
          >
            {t("friends.cancel")}
          </button>,
          t("friends.pending"),
        ),
      )}
    </ul>
  );

  return (
    <div className="friends">
      {showInvite && (
        <div className="friends-invite">
          <p>{t("friends.inviteAsk", { name: invite })}</p>
          <div className="friends-invite__actions">
            <button
              type="button"
              className="btn btn--sm btn--win"
              disabled={!!busy}
              onClick={() => void add(invite)}
            >
              {t("friends.add")}
            </button>
            <button
              type="button"
              className="btn btn--sm btn--ghost friends-x"
              aria-label={t("common.cancel")}
              onClick={() => setInvite(null)}
            >
              ✕
            </button>
          </div>
        </div>
      )}

      <form
        className="friends-add"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) void add(name.trim());
        }}
      >
        <input
          className="access-field__input"
          value={name}
          maxLength={20}
          autoCapitalize="characters"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          placeholder={t("friends.placeholder")}
          aria-label={t("friends.placeholder")}
          onChange={(e) => {
            setName(e.target.value.toUpperCase());
            setError(null);
          }}
        />
        <button
          type="submit"
          className="btn btn--sm"
          disabled={!name.trim() || !!busy}
        >
          {t("friends.add")}
        </button>
      </form>
      {error && (
        <div className="access-modal__error" role="alert">
          <Icon name="cross" />
          <span>{t(`friends.errors.${error}`)}</span>
        </div>
      )}
      <p className="friends-share">
        {t("friends.shareHint")}
        <button
          type="button"
          className="btn btn--xs btn--cream friends-share__btn"
          onClick={share}
        >
          <ShareIcon />
          {t("friends.shareLink")}
        </button>
      </p>

      {isMobile ? (
        <>
          {incoming.length > 0 && (
            <BabelPanel
              label={t("friends.incoming", { count: incoming.length })}
              tone="cyan"
              className="access-modal__panel"
            >
              {incomingList}
            </BabelPanel>
          )}
          <BabelPanel
            label={t("friends.title", { count: mine.length })}
            className="access-modal__panel"
          >
            {friendsList}
          </BabelPanel>
          {outgoing.length > 0 && (
            <BabelPanel
              label={t("friends.outgoing", { count: outgoing.length })}
              tone="pink"
              className="access-modal__panel"
            >
              {outgoingList}
            </BabelPanel>
          )}
        </>
      ) : (
        <>
          {/* Desktop: one list at a time, as tabs */}
          <SegmentedTabs
            size="sm"
            className="w100 friends-tabs"
            tabs={[
              {
                key: "friends",
                label: t("friends.tabs.friends"),
                badge: mine.length,
                className: "friends-tabs__friends",
              },
              {
                key: "incoming",
                label: t("friends.tabs.incoming"),
                badge: incoming.length,
                className: "friends-tabs__incoming is-alert",
              },
              {
                key: "outgoing",
                label: t("friends.tabs.outgoing"),
                badge: outgoing.length,
                className: "friends-tabs__outgoing is-alert",
              },
            ]}
            active={tab}
            onChange={(k) => {
              touched.current = true;
              setTab(k);
              setArmed(null);
            }}
          />
          <BabelPanel
            tone={
              tab === "incoming"
                ? "cyan"
                : tab === "outgoing"
                  ? "pink"
                  : "yellow"
            }
            className="access-modal__panel friends-panel"
          >
            {tab === "friends" ? (
              friendsList
            ) : tab === "incoming" ? (
              incoming.length ? (
                incomingList
              ) : (
                <p className="friends-empty">{t("friends.noIncoming")}</p>
              )
            ) : outgoing.length ? (
              outgoingList
            ) : (
              <p className="friends-empty">{t("friends.noOutgoing")}</p>
            )}
          </BabelPanel>
        </>
      )}
    </div>
  );
}
