import { useTranslation } from "react-i18next";

import { useUnreadCount } from "../store/useNoticesStore";
import useRejoinStore from "../store/useRejoinStore";

/** The home's four screens on phones, left to right */
export const HOME_TABS = ["play", "rooms", "ranking", "user"] as const;
export type HomeTab = (typeof HOME_TABS)[number];

const ICONS: Record<HomeTab, React.ReactNode> = {
  // The play button
  play: (
    <path d="M7.2 4.6v14.8a1.4 1.4 0 0 0 2.1 1.2l12-7.4a1.4 1.4 0 0 0 0-2.4l-12-7.4a1.4 1.4 0 0 0-2.1 1.2z" />
  ),
  rooms: (
    <>
      <circle cx="8.5" cy="7.5" r="4" />
      <path d="M1 20c0-4 3.3-6.5 7.5-6.5S16 16 16 20z" />
      <circle cx="17.2" cy="8.5" r="3.2" />
      <path d="M17.8 20H23c0-3.6-2.3-6-5.8-6-.7 0-1.3.1-1.9.3 1.7 1.4 2.5 3.4 2.5 5.7z" />
    </>
  ),
  // A podium
  ranking: <path d="M9 4h6v17H9zM2 10h6v11H2zM16 13h6v8h-6z" />,
  user: (
    <>
      <circle cx="12" cy="7.5" r="4.5" />
      <path d="M3 21c0-4.6 3.8-7.5 9-7.5s9 2.9 9 7.5z" />
    </>
  ),
};

/**
 * Phones: the app's bottom menu (JUGAR · SALAS · RANKING · YO), always there
 * while choosing (the home, a mode's menu, YO and its history); it goes when
 * a game starts. The screen's own button (EMPEZAR…) sits on top of it.
 */
export default function HomeNav({
  active,
  soft = false,
  onSelect,
}: {
  active: HomeTab;
  /** The active tab without its yellow: the screen has a main button */
  soft?: boolean;
  onSelect: (tab: HomeTab) => void;
}) {
  const { t } = useTranslation();
  const unread = useUnreadCount();
  const openRoom = useRejoinStore((s) => !!s.room);
  return (
    <nav className={`home-nav ${soft ? "home-nav--soft" : ""}`} aria-label={t("home.nav.label")}>
      {HOME_TABS.map((tab) => (
        <button
          key={tab}
          type="button"
          className={`home-nav__tab ${tab === active ? "is-active" : ""}`}
          aria-current={tab === active ? "page" : undefined}
          onClick={() => onSelect(tab)}
        >
          <span className="home-nav__icon">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {ICONS[tab]}
            </svg>
            {tab === "rooms" && openRoom && (
              <span className="count-bubble home-nav__bubble" aria-label={t("rejoin.title")}>
                !
              </span>
            )}
            {tab === "user" && unread > 0 && (
              <span
                className="count-bubble home-nav__bubble"
                aria-label={t("friends.incoming", { count: unread })}
              >
                {unread}
              </span>
            )}
          </span>
          <span className="home-nav__label">{t(`home.nav.${tab}`)}</span>
        </button>
      ))}
    </nav>
  );
}
