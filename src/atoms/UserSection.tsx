import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

import useAuthStore from "../store/useAuthStore";
import { refreshAdmin, useAdminStore } from "../services/admin";
import useClanStore from "../store/useClanStore";
import useFriendsStore, { useIncomingCount } from "../store/useFriendsStore";
import useNoticesStore, { useUnreadCount } from "../store/useNoticesStore";
import useGameStore from "../store/useGameStore";
import useUserSubview from "../store/useUserSubview";
import useSlideIn from "../hooks/useSlideIn";
import { AccountForm, EntryView, ProfileView, focusAccountBox } from "./AccessModal";
import FriendsView from "./FriendsView";
import LanguageSection from "./LanguageSection";
import NoticesView from "./NoticesView";
import { ClansContent } from "./ClansModal";
import PlayerTile from "./PlayerTile";
import SegmentedTabs from "./SegmentedTabs";
import StatsPanel from "./StatsPanel";

type Section = "notices" | "friends" | "clans" | "account" | "language";

/**
 * "Mi usuario": the player's own page, in the home's box (like a mode's
 * menu). Its sections: notices, friends, clans and the account, as tabs on
 * top. split (desktop): two boxes like a mode's menu and its ranking; the
 * notices go in the one on the right (UserNoticesBox).
 */
export default function UserSection({ split = false }: { split?: boolean }) {
  const { t } = useTranslation();
  // (no notices tab when they have their own box)
  const withNotices = !split;
  const setUserOpen = useGameStore((s) => s.setUserOpen);
  const playerName = useGameStore((s) => s.playerName);
  const isAccount = useAuthStore((s) => s.status === "account");
  const accountId = useAuthStore((s) => (s.status === "account" ? (s.user?.id ?? null) : null));
  const isAdmin = useAdminStore((s) => s.isAdmin && s.userId === accountId && !!accountId);
  useEffect(() => {
    void refreshAdmin(accountId);
  }, [accountId]);
  const incoming = useIncomingCount();
  const unread = useUnreadCount();
  // Asked for (a toast, a friend link) or the first one: the account
  const [section, setSection] = useState<Section>(() => {
    const asked = useNoticesStore.getState().openSection;
    if (asked && (asked !== "notices" || withNotices)) return asked;
    if (useFriendsStore.getState().invite) return "friends";
    return "account";
  });
  const openSection = useNoticesStore((s) => s.openSection);
  useEffect(() => {
    if (!openSection) return;
    if (openSection !== "notices" || withNotices) setSection(openSection);
    useNoticesStore.getState().setOpenSection(null);
  }, [openSection, withNotices]);
  // Guests asked to make an account (CREAR CUENTA in friends or clans): the
  // CUENTA tab, on its form (phones) or pointing at the form on the right
  // (desktop)
  const askAccount = useNoticesStore((s) => s.askAccount);
  const [entryTab, setEntryTab] = useState<"guest" | "account" | undefined>(undefined);
  useEffect(() => {
    if (!askAccount) return;
    setSection("account");
    setEntryTab("account");
    useNoticesStore.getState().setAskAccount(false);
    if (split) window.setTimeout(focusAccountBox, 350);
  }, [askAccount, split]);
  const close = () => setUserOpen(false);
  const customize = () => {
    useClanStore.getState().setView("list");
    setSection("account");
    if (isAccount) useUserSubview.getState().setWantEdit(true);
    else {
      setEntryTab("guest");
      window.setTimeout(() => {
        const field = document.getElementById("access-guest-name") as HTMLInputElement | null;
        field?.focus();
        field?.select();
      }, 50);
    }
  };
  // Inside a view of a section (a clan, a new clan, the icon…): no tabs, and
  // "back" goes back to the section
  const clanView = useClanStore((s) => s.view);
  const subBack = useUserSubview((s) => s.back);
  const inClanView = section === "clans" && clanView !== "list";
  const sub = inClanView || !!subBack;
  const back = () => {
    if (inClanView) useClanStore.getState().setView("list");
    else if (subBack) subBack();
    else close();
  };
  // The admin page (/admin, admins only): its button on top
  const navigate = useNavigate();

  // The clans inside the page (their views don't open the window)
  useEffect(() => {
    const clans = useClanStore.getState();
    clans.setEmbedded(true);
    clans.setView("list");
    void clans.load();
    return () => useClanStore.getState().setEmbedded(false);
  }, []);

  const sections: { key: Section; label: string; badge?: number }[] = [
    { key: "account", label: t("user.tabs.account") },
    ...(isAccount && withNotices
      ? [{ key: "notices" as const, label: t("user.tabs.notices"), badge: unread }]
      : []),
    { key: "friends", label: t("user.tabs.friends"), badge: incoming },
    { key: "clans", label: t("user.tabs.clans") },
    { key: "language", label: t("user.tabs.language") },
  ];

  // Switching tabs: the section slides in from the side of its tab; a view
  // inside a section comes from the right, and back from the left
  const bodyRef = useSlideIn<HTMLDivElement>(
    `${section}-${inClanView ? clanView : ""}-${subBack ? "sub" : ""}`,
    sub ? 100 : sections.findIndex((s) => s.key === section),
  );

  const pick = (key: Section) => {
    setSection(key);
    if (key === "clans") useClanStore.getState().setView("list");
  };

  return (
    <>
      <div className="mode-head">
        <button
          type="button"
          className="btn btn--xs btn--ghost mode-head__back"
          onClick={back}
          aria-label={t("common.back")}
          title={t("common.back")}
        >
          <span aria-hidden="true">‹</span>
          <span className="mode-head__back-label" aria-hidden="true">
            {t("common.back")}
          </span>
        </button>
        {/* The player's icon and name, like a mode's heading: tapped,
            straight to customizing them (guests: their name) */}
        <button
          type="button"
          className="mode-head__badge mode-head__badge--user mode-head__badge--button"
          onClick={customize}
          title={t("user.customize")}
        >
          <PlayerTile size="sm" />
          {playerName || t("user.heading")}
        </button>
        {isAdmin && (
          <button
            type="button"
            className="btn btn--xs mode-head__admin"
            onClick={() => navigate("/admin")}
            aria-label={t("user.tabs.admin")}
            title={t("user.tabs.admin")}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 20V11M10 20V5M16 20v-6M22 20H2" />
            </svg>
          </button>
        )}
      </div>
      {!sub && (
        <SegmentedTabs
          className="w100 user-section__tabs"
          tabs={sections}
          active={section}
          onChange={pick}
        />
      )}
      <div className="user-section">
        {/* The same pieces as the windows (forms, panels, rows) */}
        <div className="user-section__body access-modal" ref={bodyRef}>
          {section === "notices" && isAccount && withNotices ? (
            <NoticesView />
          ) : section === "friends" ? (
            <FriendsView />
          ) : section === "clans" ? (
            <ClansContent />
          ) : section === "language" ? (
            <LanguageSection />
          ) : isAccount ? (
            <>
              <StatsPanel />
              {/* (accounts: guests' games are kept, but only seen once
                  they have one) Its own screen, the whole box */}
              <button
                type="button"
                className="user-history-open"
                onClick={() =>
                  useUserSubview
                    .getState()
                    .setHistory(
                      true,
                      document
                        .querySelector(".game__container--home > .h-section")
                        ?.getBoundingClientRect().height ?? null,
                    )
                }
              >
                <span className="user-history-open__text">
                  <strong>{t("history.open")}</strong>
                  <small>{t("history.openHint")}</small>
                </span>
                <span className="user-history-open__arrow" aria-hidden="true">
                  ›
                </span>
              </button>
              <ProfileView onDone={close} inSection />
            </>
          ) : (
            <EntryView onDone={close} inSection guestOnly={split} initialTab={entryTab} />
          )}
        </div>
      </div>
    </>
  );
}

/**
 * Desktop "Mi usuario": the notices in their own box, on the right (where a
 * mode's ranking goes). Guests: the account form itself (create one or sign
 * in), next to the guest part on the left, so switching nothing jumps.
 */
export function UserNoticesBox() {
  const { t } = useTranslation();
  const isAccount = useAuthStore((s) => s.status === "account");
  const setUserOpen = useGameStore((s) => s.setUserOpen);
  return (
    <>
      <div className="user-notices__head">
        <h2 className="top-scores__title">{isAccount ? t("user.tabs.notices") : t("user.accountBox.title")}</h2>
      </div>
      <div className={`user-section__body access-modal user-notices__body ${isAccount ? "" : "user-account-box"}`}>
        {isAccount ? (
          <NoticesView />
        ) : (
          <>
            <p className="user-account-box__hint">{t("user.accountBox.hint")}</p>
            <AccountForm onDone={() => setUserOpen(false)} />
          </>
        )}
      </div>
    </>
  );
}
