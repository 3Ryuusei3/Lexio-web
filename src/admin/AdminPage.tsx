/**
 * /admin: the admin page, apart from the game (its own look: a plain tool
 * with tables and numbers). Only for admin accounts: the server checks every
 * call; here, without one, it says so. Loaded on its own (lazy route).
 */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { refreshAdmin, useAdminStore, type PlayerRef } from "../services/admin";
import useAuthStore from "../store/useAuthStore";
import { GameDetail, GamesTable, PlayerDetail, Players, type Open } from "./People";
import Babel from "./Babel";
import Exits from "./Exits";
import Rounds from "./Rounds";
import Summary from "./Summary";
import Usage from "./Usage";
import { Log, Requests, WordStats } from "./Words";
import "./admin.css";

const SECTIONS = ["summary", "usage", "players", "games", "requests", "words", "rounds", "babel", "exits", "log"] as const;
type Section = (typeof SECTIONS)[number];
type View = { kind: "player"; ref: PlayerRef } | { kind: "game"; id: number; from?: PlayerRef };

const fromHash = (): Section => {
  const h = window.location.hash.slice(1) as Section;
  return SECTIONS.includes(h) ? h : "summary";
};

export default function AdminPage() {
  const { t } = useTranslation();
  const status = useAuthStore((s) => s.status);
  const userId = useAuthStore((s) => (s.status === "account" ? (s.user?.id ?? null) : null));
  const name = useAuthStore((s) => s.profile?.name);
  const isAdmin = useAdminStore((s) => s.isAdmin && s.userId === userId && !!userId);
  const [checked, setChecked] = useState(false);
  const [section, setSection] = useState<Section>(fromHash);
  const [stack, setStack] = useState<View[]>([]);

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
    const on = () => setSection(fromHash());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);

  const go = (s: Section) => {
    setStack([]);
    window.location.hash = s;
    setSection(s);
    document.querySelector(".adm")?.scrollTo(0, 0);
  };
  const open: Open = (v) => {
    setStack((st) => [...st, v]);
    document.querySelector(".adm")?.scrollTo(0, 0);
  };
  const top = stack[stack.length - 1];

  const body = () => {
    if (status === "loading" || (!checked && !isAdmin)) return <p className="adm-empty">{t("admin.page.loading")}</p>;
    if (!isAdmin)
      return (
        <div className="adm-denied">
          <p>{status === "account" ? t("admin.page.notAdmin", { name }) : t("admin.page.signIn")}</p>
          <Link className="adm-btn" to="/">
            {t("admin.page.toGame")}
          </Link>
        </div>
      );
    if (top?.kind === "player") return <PlayerDetail key={JSON.stringify(top.ref)} refTo={top.ref} open={open} />;
    if (top?.kind === "game") return <GameDetail key={top.id} id={top.id} from={top.from} open={open} />;
    switch (section) {
      case "summary":
        return <Summary goWords={() => go("requests")} />;
      case "usage":
        return <Usage />;
      case "players":
        return <Players open={open} />;
      case "games":
        return <GamesTable open={open} title={t("admin.page.nav.games")} />;
      case "requests":
        return <Requests />;
      case "words":
        return <WordStats />;
      case "rounds":
        return <Rounds />;
      case "babel":
        return <Babel />;
      case "exits":
        return <Exits />;
      case "log":
        return <Log />;
    }
  };

  return (
    <div className="adm">
      <header className="adm-top">
        <strong className="adm-brand">LEXIO · Admin</strong>
        {isAdmin && (
          <nav className="adm-nav">
            {SECTIONS.map((s) => (
              <button key={s} type="button" className={section === s && !top ? "is-on" : ""} onClick={() => go(s)}>
                {t(`admin.page.nav.${s}`)}
              </button>
            ))}
          </nav>
        )}
        <span className="adm-spacer" />
        {name && <span className="adm-who">{name}</span>}
        <Link className="adm-link" to="/">
          {t("admin.page.toGame")}
        </Link>
      </header>
      <main className="adm-main">
        {top && (
          <button type="button" className="adm-btn adm-back" onClick={() => setStack((s) => s.slice(0, -1))}>
            ← {t("admin.page.back")}
          </button>
        )}
        {body()}
      </main>
    </div>
  );
}
