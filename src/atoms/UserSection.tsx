import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import useMobileLayout from "../hooks/useMobileLayout";
import useAuthStore from "../store/useAuthStore";
import useClanStore from "../store/useClanStore";
import useGameStore from "../store/useGameStore";
import { EntryView, Icon, ProfileView } from "./AccessModal";
import ClanEmblem from "./ClanEmblem";
import { ClansContent } from "./ClansModal";
import PlayerTile from "./PlayerTile";
import SegmentedTabs from "./SegmentedTabs";
import StatsPanel from "./StatsPanel";

type Section = "clans" | "account";

/** Home: the player's tile, "Mi usuario" (opens the section) */
export function UserTile() {
  const { t } = useTranslation();
  const setUserOpen = useGameStore((s) => s.setUserOpen);
  return (
    <button type="button" className="mode-tile user-tile" onClick={() => setUserOpen(true)}>
      <PlayerTile />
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
  const [section, setSection] = useState<Section>(isAccount ? "clans" : "account");
  const close = () => setUserOpen(false);

  // The clans inside the page (their views don't open the window)
  useEffect(() => {
    const clans = useClanStore.getState();
    clans.setEmbedded(true);
    clans.setView("list");
    void clans.load();
    return () => useClanStore.getState().setEmbedded(false);
  }, []);

  const sections: { key: Section; label: string; icon: ReactNode }[] = [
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
          tabs={sections.map(({ key, label }) => ({ key, label }))}
          active={section}
          onChange={pick}
        />
      )}
      <div className="user-section">
        {!isMobile && (
          <nav className="user-section__nav" aria-label={t("user.title")}>
            {sections.map(({ key, label, icon }) => (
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
              </button>
            ))}
          </nav>
        )}
        {/* The same pieces as the windows (forms, panels, rows) */}
        <div className="user-section__body access-modal">
          {section === "clans" ? (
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
