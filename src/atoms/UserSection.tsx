import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import useMobileLayout from "../hooks/useMobileLayout";
import useAuthStore from "../store/useAuthStore";
import useClanStore from "../store/useClanStore";
import useFriendsStore, { useIncomingCount } from "../store/useFriendsStore";
import useGameStore from "../store/useGameStore";
import { EntryView, Icon, ProfileView } from "./AccessModal";
import ClanEmblem from "./ClanEmblem";
import FriendsView from "./FriendsView";
import { ClansContent } from "./ClansModal";
import PlayerTile from "./PlayerTile";
import SegmentedTabs from "./SegmentedTabs";
import StatsPanel from "./StatsPanel";

type Section = "friends" | "clans" | "account";

/** Home: the player's tile, "Mi usuario" (opens the section) */
export function UserTile() {
  const { t } = useTranslation();
  const setUserOpen = useGameStore((s) => s.setUserOpen);
  const incoming = useIncomingCount();
  return (
    <button type="button" className="mode-tile user-tile" onClick={() => setUserOpen(true)}>
      <PlayerTile />
      {incoming > 0 && (
        <span className="count-bubble user-tile__bubble" aria-label={t("friends.incoming", { count: incoming })}>
          {incoming}
        </span>
      )}
      <span className="mode-tile__body">
        <span className="mode-tile__name">{t("user.title")}</span>
        <span className="mode-tile__desc">{t("user.desc")}</span>
      </span>
      <span className="mode-tile__chevron" aria-hidden="true">
        ›
      </span>
    </button>
  );
}

/**
 * "Mi usuario": the player's own page, in the home's box (like a mode's
 * menu). Its sections: the clans and the account. Desktop: a column of
 * sections on the left; phones: tabs on top.
 */
export default function UserSection() {
  const { t } = useTranslation();
  const isMobile = useMobileLayout();
  const setUserOpen = useGameStore((s) => s.setUserOpen);
  const isAccount = useAuthStore((s) => s.status === "account");
  const incoming = useIncomingCount();
  // A friend link opens the friends; otherwise the first section (guests:
  // the account, to make one)
  const [section, setSection] = useState<Section>(() =>
    isAccount || useFriendsStore.getState().invite ? "friends" : "account",
  );
  const close = () => setUserOpen(false);

  // The clans inside the page (their views don't open the window)
  useEffect(() => {
    const clans = useClanStore.getState();
    clans.setEmbedded(true);
    clans.setView("list");
    void clans.load();
    return () => useClanStore.getState().setEmbedded(false);
  }, []);

  const sections: { key: Section; label: string; icon: ReactNode; badge?: number }[] = [
    { key: "friends", label: t("user.tabs.friends"), icon: <Icon name="users" />, badge: incoming },
    {
      key: "clans",
      label: t("user.tabs.clans"),
      icon: <ClanEmblem emblem="shield" color="yellow" size="sm" />,
    },
    { key: "account", label: t("user.tabs.account"), icon: <Icon name="key" /> },
  ];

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
          onClick={close}
          aria-label={t("common.back")}
          title={t("common.back")}
        >
          <span aria-hidden="true">‹</span>
          <span className="mode-head__back-label" aria-hidden="true">
            {t("common.back")}
          </span>
        </button>
        <span className="mode-head__badge mode-head__badge--user">
          <PlayerTile size="sm" />
          {t("user.heading")}
        </span>
      </div>
      {isMobile && (
        <SegmentedTabs
          className="w100 user-section__tabs"
          tabs={sections.map(({ key, label, badge }) => ({ key, label, badge }))}
          active={section}
          onChange={pick}
        />
      )}
      <div className="user-section">
        {!isMobile && (
          <nav className="user-section__nav" aria-label={t("user.title")}>
            {sections.map(({ key, label, icon, badge }) => (
              <button
                key={key}
                type="button"
                className={`user-section__nav-item ${key === section ? "is-active" : ""}`}
                aria-current={key === section ? "page" : undefined}
                onClick={() => pick(key)}
              >
                <span className="user-section__nav-icon" aria-hidden="true">
                  {icon}
                </span>
                {label}
                {!!badge && <span className="count-bubble">{badge}</span>}
              </button>
            ))}
          </nav>
        )}
        {/* The same pieces as the windows (forms, panels, rows) */}
        <div className="user-section__body access-modal">
          {section === "friends" ? (
            <FriendsView />
          ) : section === "clans" ? (
            <ClansContent />
          ) : isAccount ? (
            <>
              <StatsPanel />
              <ProfileView onDone={close} inSection />
            </>
          ) : (
            <EntryView onDone={close} />
          )}
        </div>
      </div>
    </>
  );
}
