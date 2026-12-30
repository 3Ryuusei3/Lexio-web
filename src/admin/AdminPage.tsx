/**
 * /admin: the admin page, apart from the game (its own look: a plain tool
 * with tables and numbers). Only for admin accounts: the server checks every
 * call; here, without one, it says so. Loaded on its own (lazy route).
 *
 * A menu by groups on the left (on phones, behind a button), one page per
 * mode, and the period and language picked once for all (./nav).
 */
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { getAdminSummary, refreshAdmin, useAdminStore } from "../services/admin";
import useAuthStore from "../store/useAuthStore";
import Exits from "./Exits";
import ModePage from "./ModePage";
import { GameDetail, GamesPage, PlayerDetail, Players } from "./People";
import Rooms from "./Rooms";
import Rounds from "./Rounds";
import Summary from "./Summary";
import Usage from "./Usage";
import Visits from "./Visits";
import { Log, Requests, WordStats } from "./Words";
import { MODE_COLORS, useLoad } from "./hooks";
import { ModeSymbol, SECTION_COLORS, SectionIcon } from "./icons";
import { href, isMode, MODES, modeHref, PERIODS, useFilters, useRoute, type Lang } from "./nav";
import { Choice, ModeName } from "./ui";
import logo from "../assets/admin-logo.svg";
import "./admin.css";
import { navigate } from "../utils/navigation";

const SECTIONS = ["summary", "visits", "usage", "players", "games", "rooms", "requests", "words", "rounds", "exits", "log"] as const;
type Section = (typeof SECTIONS)[number];
/** The menu (the modes go between the first two groups) */
const GROUPS: { key: string; items: Section[] }[] = [
  { key: "general", items: ["summary", "visits", "usage"] },
  { key: "who", items: ["players", "games", "rooms"] },
  { key: "words", items: ["requests", "words", "rounds"] },
  { key: "more", items: ["exits", "log"] },
];
/** Which sections are asked by period / by language */
const BY_DAYS: string[] = ["summary", "visits", "usage", "words", "rounds", "rooms", "exits", "mode"];
const BY_LANGUAGE: string[] = ["words", "rooms", "rounds", "exits", "mode"];

/** Where the page was scrolled to at each address (back returns there) */
const scrolls = new Map<string, number>();

/** To the game, without loading the page again (a new tab, as any link) */
const toGame = (e: MouseEvent) => {
  if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  navigate("/");
};

export default function AdminPage() {
  const { t } = useTranslation();
  const status = useAuthStore((s) => s.status);
  const userId = useAuthStore((s) => (s.status === "account" ? (s.user?.id ?? null) : null));
  const name = useAuthStore((s) => s.profile?.name);
  const isAdmin = useAdminStore((s) => s.isAdmin && s.userId === userId && !!userId);
  const [checked, setChecked] = useState(false);
  const [menu, setMenu] = useState(false);
  const { path, q } = useRoute();
  const root = useRef<HTMLDivElement>(null);

  // (#babel: an old link)
  const kind = path[0] === "babel" ? "mode" : (path[0] ?? "summary");
  const mode = path[0] === "babel" ? "babel" : kind === "mode" ? path[1] : undefined;
  const section: string = kind === "mode" ? (isMode(mode) ? "mode" : "summary")
    : kind === "player" || kind === "game" || SECTIONS.includes(kind as Section) ? kind : "summary";
  const at = path.join("/");

  useEffect(() => {
    useAuthStore.getState().init();
    document.title = "LEXIO · Admin";
    document.documentElement.classList.add("adm-page");
    return () => document.documentElement.classList.remove("adm-page");
  }, []);
  useEffect(() => {
    if (status === "loading") return;
    setChecked(false);
    void refreshAdmin(userId).finally(() => setChecked(true));
  }, [status, userId]);
  useEffect(() => {
    setMenu(false);
    const el = root.current;
    if (!el) return;
    el.scrollTo(0, scrolls.get(at) ?? 0);
    const keep = () => scrolls.set(at, el.scrollTop);
    el.addEventListener("scroll", keep, { passive: true });
    return () => el.removeEventListener("scroll", keep);
  }, [at]);

  const title: ReactNode =
    section === "mode" ? t(`admin.modes.${mode}`)
    : section === "player" ? t("admin.nav.player")
    : section === "game" ? t("admin.nav.game")
    : t(`admin.page.nav.${section}`);

  const body = () => {
    switch (section) {
      case "mode":
        return <ModePage key={mode} mode={mode as (typeof MODES)[number]} tab={path[0] === "babel" ? undefined : path[2]} />;
      case "player":
        return path[2] ? <PlayerDetail key={at} refTo={path[1] === "d" ? { device: path[2] } : { user: path[2] }} /> : null;
      case "game":
        return <GameDetail key={at} id={Number(path[1])} from={q.from} />;
      case "visits":
        return <Visits />;
      case "usage":
        return <Usage />;
      case "players":
        return <Players />;
      case "games":
        return <GamesPage />;
      case "rooms":
        return <Rooms />;
      case "requests":
        return <Requests />;
      case "words":
        return <WordStats />;
      case "rounds":
        return <Rounds />;
      case "exits":
        return <Exits />;
      case "log":
        return <Log />;
      default:
        return <Summary />;
    }
  };

  const denied = !isAdmin && checked && status !== "loading";
  return (
    <div className="adm" ref={root}>
      <header className="adm-top">
        {isAdmin && (
          <button type="button" className="adm-menu-btn" aria-label={t("admin.nav.menu")} aria-expanded={menu} onClick={() => setMenu((v) => !v)}>
            <img src={logo} alt="" />
            <span className="adm-lines" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          </button>
        )}
        <a className={`adm-brand ${isAdmin ? "adm-brand--wide" : ""}`} href={href("summary")}>
          <img src={logo} alt="LEXIO · Admin" />
        </a>
        <span className="adm-spacer" />
        {name && <span className="adm-who">{name}</span>}
        <a className="adm-link" href="/" onClick={toGame}>
          {t("admin.page.toGame")}
        </a>
      </header>
      {denied ? (
        <main className="adm-main">
          <div className="adm-denied">
            <p>{status === "account" ? t("admin.page.notAdmin", { name }) : t("admin.page.signIn")}</p>
            <a className="adm-btn" href="/" onClick={toGame}>
              {t("admin.page.toGame")}
            </a>
          </div>
        </main>
      ) : !isAdmin ? (
        <main className="adm-main">
          <p className="adm-empty">{t("admin.page.loading")}</p>
        </main>
      ) : (
        <div className="adm-body">
          <Menu open={menu} section={section} mode={mode} close={() => setMenu(false)} />
          <main className="adm-main">
            <div className="adm-head" style={{ "--c": section === "mode" ? MODE_COLORS[mode!] : SECTION_COLORS[section] } as CSSProperties}>
              {(section === "player" || section === "game") && (
                <button type="button" className="adm-btn" onClick={() => window.history.back()}>
                  ← {t("admin.page.back")}
                </button>
              )}
              <span className="adm-head__icon">{section === "mode" ? <ModeSymbol mode={mode!} /> : <SectionIcon name={section} />}</span>
              <h1>{title}</h1>
              <span className="adm-spacer" />
              <FilterBar days={BY_DAYS.includes(section)} language={BY_LANGUAGE.includes(section)} both={section !== "words"} />
            </div>
            {body()}
          </main>
        </div>
      )}
    </div>
  );
}

function Menu({ open, section, mode, close }: { open: boolean; section: string; mode?: string; close: () => void }) {
  const { t } = useTranslation();
  // (how many wait to be looked at)
  const { data } = useLoad(() => getAdminSummary(1), [], "pending");
  const pending = data ? data.totals.requests + data.totals.feedback : 0;
  const item = (key: string, to: string, on: boolean, label: ReactNode, color: string, badge = 0) => (
    <a key={key} href={to} style={{ "--c": color } as CSSProperties} className={on ? "is-on" : ""} aria-current={on ? "page" : undefined} onClick={close}>
      {label}
      {badge > 0 && <span className="adm-badge">{badge}</span>}
    </a>
  );
  const group = (key: string, items: ReactNode) => (
    <div key={key} className="adm-menu__group">
      <h2>{t(`admin.nav.group.${key}`)}</h2>
      {items}
    </div>
  );
  const [first, ...rest] = GROUPS;
  const sections = (g: (typeof GROUPS)[number]) =>
    group(
      g.key,
      g.items.map((s) => item(s, href(s), section === s, <><span className="adm-mode"><SectionIcon name={s} /></span>{t(`admin.page.nav.${s}`)}</>, SECTION_COLORS[s], s === "requests" ? pending : 0)),
    );
  return (
    <nav className={`adm-menu ${open ? "is-open" : ""}`}>
      {sections(first)}
      {group("modes", MODES.map((m) => item(m, modeHref(m), section === "mode" && mode === m, <ModeName mode={m} />, MODE_COLORS[m])))}
      {rest.map(sections)}
    </nav>
  );
}

function FilterBar({ days: byDays, language, both }: { days: boolean; language: boolean; both: boolean }) {
  const { t } = useTranslation();
  const { days, lang, set } = useFilters();
  return (
    <>
      {language && (
        <Choice<Lang>
          value={!both && lang === "all" ? "es" : lang}
          options={[
            ...(both ? [{ key: "all" as const, label: t("admin.nav.bothLanguages") }] : []),
            { key: "es", label: "ES" },
            { key: "en", label: "EN" },
          ]}
          onChange={(k) => set({ lang: k })}
        />
      )}
      {byDays && (
        <Choice
          value={days}
          options={PERIODS.map((p) => ({ key: p, label: t(p === 365 ? "admin.nav.year" : "admin.page.days", { n: p }) }))}
          onChange={(d) => set({ days: d })}
        />
      )}
    </>
  );
}
