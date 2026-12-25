/**
 * The admin page's addresses, all in the #hash, so the browser's back works,
 * a number can be opened in another tab and a view can be kept as a link:
 *   #mode/fiesta/games?game=pesca   #games?mode=babel&day=2026-12-20
 *   #player/u/<id>   #player/d/<device>   #game/123
 * And what is picked once for every section: the period and the language.
 */
import { useSyncExternalStore } from "react";
import { create } from "zustand";

import type { PlayerRef } from "../services/admin";

export const MODES = ["arcade", "babel", "sprint", "daily", "fiesta", "infinite"] as const;
export type Mode = (typeof MODES)[number];
export const isMode = (m: string | undefined): m is Mode => MODES.includes(m as Mode);

export type Query = Record<string, string>;
type Params = Record<string, string | number | null | undefined>;

export interface Route {
  path: string[];
  q: Query;
}

export const href = (path: string, q: Params = {}) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v !== null && v !== undefined && v !== "") p.set(k, String(v));
  const s = p.toString();
  return `#${path}${s ? `?${s}` : ""}`;
};

export const parseHash = (hash: string): Route => {
  const [path, query = ""] = hash.replace(/^#/, "").split("?");
  return {
    path: path.split("/").filter(Boolean).map(decodeURIComponent),
    q: Object.fromEntries(new URLSearchParams(query)),
  };
};

export const playerHref = (ref: PlayerRef) =>
  "user" in ref ? href(`player/u/${ref.user}`) : href(`player/d/${encodeURIComponent(ref.device)}`);
export const gameHref = (id: number, q: Params = {}) => href(`game/${id}`, q);
/** The games behind a number */
export const gamesHref = (q: Params = {}) => href("games", q);
export const modeHref = (mode: string, tab?: string, q: Params = {}) => href(`mode/${mode}${tab ? `/${tab}` : ""}`, q);

const listen = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};
let last: { hash: string; route: Route } | null = null;
const current = () => {
  const hash = window.location.hash;
  if (last?.hash !== hash) last = { hash, route: parseHash(hash) };
  return last!.route;
};
export const useRoute = () => useSyncExternalStore(listen, current);

export const go = (to: string) => {
  window.location.hash = to;
};

/** Changes what the page is filtered by, without a step in the history */
export const setQuery = (change: Params) => {
  const { path, q } = current();
  window.history.replaceState(window.history.state, "", href(path.map(encodeURIComponent).join("/"), { ...q, ...change }));
  window.dispatchEvent(new Event("hashchange"));
};

/** Something picked on a page (a tab, a filter), kept in its address */
export function useParam<T extends string>(key: string, first: T): [T, (v: T) => void] {
  const { q } = useRoute();
  return [(q[key] as T | undefined) ?? first, (v) => setQuery({ [key]: v === first ? null : v })];
}

// ── The period and the language ─────────────────────────────────────────
export const PERIODS = [7, 30, 90, 365] as const;
export type Period = (typeof PERIODS)[number];
export type Lang = "all" | "es" | "en";
const KEY = "lexio-admin-filters";

const saved = (): { days: Period; lang: Lang } => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}") as { days?: Period; lang?: Lang };
    return {
      days: PERIODS.includes(v.days as Period) ? v.days! : 30,
      lang: v.lang === "es" || v.lang === "en" ? v.lang : "all",
    };
  } catch {
    return { days: 30, lang: "all" };
  }
};

interface Filters {
  days: Period;
  lang: Lang;
  set: (p: { days?: Period; lang?: Lang }) => void;
}
export const useFilters = create<Filters>()((set, get) => ({
  ...saved(),
  set: (p) => {
    set(p);
    try {
      localStorage.setItem(KEY, JSON.stringify({ days: get().days, lang: get().lang }));
    } catch {
      /* only for the next visit */
    }
  },
}));

/** For the calls that take one language: asked for each one */
export const perLanguage = <T>(lang: Lang, ask: (language: "es" | "en") => Promise<T>): Promise<T[]> =>
  Promise.all((lang === "all" ? (["es", "en"] as const) : [lang]).map(ask));
