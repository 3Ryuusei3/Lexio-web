import { useEffect, useState, type ReactNode } from "react";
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
import useMobileLayout from "../hooks/useMobileLayout";
import { AccountForm, EntryView, ProfileView, focusAccountBox } from "./AccessModal";
import FitText from "./FitText";
import FriendsView from "./FriendsView";
import LanguageSection from "./LanguageSection";
import NoticesView from "./NoticesView";
import { ClansContent } from "./ClansModal";
import PlayerTile from "./PlayerTile";
import SegmentedTabs from "./SegmentedTabs";
import StatsPanel from "./StatsPanel";

/** The list's icons (phones) */
const MENU_ICONS: Record<string, ReactNode> = {
  notices: <path d="M6 16V10a6 6 0 0 1 12 0v6l1.5 2.5h-15zM10 21.5h4" />,
  friends: (
    <>
      <circle cx="9" cy="8" r="3.6" />
      <path d="M2.5 20c0-3.6 2.6-6 6.5-6s6.5 2.4 6.5 6M16 4.8a3.6 3.6 0 0 1 0 6.4M18.5 14.5c1.9.9 3 2.9 3 5.5" />
    </>
  ),
  clans: <path d="M12 2.8l8 2.8v6c0 4.8-3.2 8-8 9.8-4.8-1.8-8-5-8-9.8v-6z" />,
  history: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5.5l3.5 2" />
    </>
  ),
  account: (
    <>
      <circle cx="12" cy="8" r="4.2" />
      <path d="M4 20.5c0-4 3.3-6.5 8-6.5s8 2.5 8 6.5" />
    </>
  ),
  language: <path d="M3 7h9M18 7h3M3 17h3M12 17h9M15 4.5v5M9 14.5v5" />,
};

type Section = "notices" | "friends" | "clans" | "account" | "language";

/**
 * "Mi usuario": the player's own page, in the home's box (like a mode's
 * menu). Its sections: notices, friends, clans and the account, as tabs on
 * top. split (desktop): two boxes like a mode's menu and its ranking; the
 * notices go in the one on the right (UserNoticesBox). Phones (YO, in the
 * bottom menu): a list of the sections; each opens in its place, with
 * "back" to the list.
 */
export default function UserSection({
  split = false,
  actions,
}: {
  split?: boolean;
  /** Phones: buttons under the list (how to play, install…) */
  actions?: ReactNode;
}) {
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
  const isMobile = useMobileLayout();
  // Asked for (a toast, a friend link) or the first one: the account
  // (phones: null, the list)
  const [picked, setSection] = useState<Section | null>(() => {
    const asked = useNoticesStore.getState().openSection;
    if (asked && (asked !== "notices" || withNotices)) return asked;
    if (useFriendsStore.getState().invite) return "friends";
    return isMobile ? null : "account";
  });
  // (a phone-wide window made wider with the list open: desktop has no list)
  const section = picked ?? (isMobile ? null : "account");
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
    // (a view inside a clan too: editing it)
    if (subBack) subBack();
    else if (inClanView) useClanStore.getState().setView("list");
    else if (isMobile) setSection(null);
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
  const openHistory = () =>
    useUserSubview
      .getState()
      .setHistory(
        true,
        document.querySelector(".game__container--home > .h-section")?.getBoundingClientRect()
          .height ?? null,
      );

  const pick = (key: Section) => {
    setSection(key);
    if (key === "clans") useClanStore.getState().setView("list");
  };

  const adminButton = isAdmin && (
    <button
      type="button"
      className="btn btn--xs mode-head__admin"
      onClick={() => navigate("/admin")}
      aria-label={t("user.tabs.admin")}
      title={t("user.tabs.admin")}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {/* (three rising bars, solid like the bottom menu's icons) */}
        <rect x="2.5" y="13.5" width="5" height="8" rx="1.4" />
        <rect x="9.5" y="8" width="5" height="13.5" rx="1.4" />
        <rect x="16.5" y="2.5" width="5" height="19" rx="1.4" />
      </svg>
    </button>
  );

  if (isMobile && section === null) {
    const row = (key: string, label: string, onClick: () => void, badge = 0) => (
      <button key={key} type="button" className="user-menu__row" onClick={onClick}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          {MENU_ICONS[key]}
        </svg>
        <span className="user-menu__label">{label}</span>
        {badge > 0 && <span className="count-bubble">{badge}</span>}
        <span className="user-menu__arrow" aria-hidden="true">
          ›
        </span>
      </button>
    );
    const byKey = (key: Section) => {
      const s = sections.find((x) => x.key === key);
      return s && row(key, s.label, () => pick(key), s.badge);
    };
    return (
      <div className="user-menu">
        <div className="user-menu__head">
          <button type="button" className="user-menu__player" onClick={customize} title={t("user.customize")}>
            <PlayerTile />
            <FitText className="user-menu__name">{playerName || t("user.heading")}</FitText>
          </button>
          {adminButton}
        </div>
        {byKey("notices")}
        {byKey("friends")}
        {byKey("clans")}
        {isAccount && row("history", t("history.open"), openHistory)}
        {byKey("account")}
        {byKey("language")}
        <div className="user-menu__actions">{actions}</div>
      </div>
    );
  }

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
          {/* (phones: the section picked in the list) */}
          {!isMobile && <PlayerTile size="sm" />}
          {isMobile
            ? sections.find((x) => x.key === section)?.label
            : playerName || t("user.heading")}
        </button>
        {adminButton}
      </div>
      {!sub && !isMobile && section && (
        <SegmentedTabs
          className="w100 user-section__tabs"
          tabs={sections}
          active={section}
          onChange={pick}
        />
      )}
      <div className="user-section">
        {/* The same pieces as the windows (forms, panels, rows) */}
        <div className={`user-section__body access-modal ${subBack ? "is-sub" : ""}`} ref={bodyRef}>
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
                  they have one) Its own screen, the whole box
                  (phones: a row of the list) */}
              {!isMobile && (
                <button
                  type="button"
                  className="user-history-open"
                  onClick={openHistory}
                >
                  <span className="user-history-open__text">
                    <strong>{t("history.open")}</strong>
                    <small>{t("history.openHint")}</small>
                  </span>
                  <span className="user-history-open__arrow" aria-hidden="true">
                    ›
                  </span>
                </button>
              )}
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
