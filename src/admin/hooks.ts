/** The admin page's helpers: number and date formats, loading a call */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { daysToAsk } from "../domain/adminStats";
import { getAdminSummary, getGameInfo } from "../services/admin";
import { perLanguage, useFilters, type Lang } from "./nav";

export const useFmt = () => {
  const { i18n, t } = useTranslation();
  const lang = i18n.language;
  return {
    n: (v: number | null | undefined, digits = 0) =>
      v == null || Number.isNaN(v)
        ? "–"
        : v.toLocaleString(lang, { maximumFractionDigits: digits, minimumFractionDigits: 0 }),
    pct: (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "–"),
    difficulty: (d?: string | null) => (d ? t(`admin.difficulty.${d}`, { defaultValue: d }) : "–"),
    /** 2026-12-25 → 25/12 */
    day: (d: string) => d.slice(5).split("-").reverse().join("/"),
    date: (iso?: string | null) =>
      iso ? new Date(iso).toLocaleDateString(lang, { day: "2-digit", month: "2-digit", year: "2-digit" }) : "–",
    dateTime: (iso?: string | null) =>
      iso
        ? new Date(iso).toLocaleString(lang, {
            day: "2-digit",
            month: "2-digit",
            year: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
          })
        : "–",
    ms: (v?: number | null) => {
      if (!v || v < 0) return "–";
      const s = Math.round(v / 1000);
      const h = Math.floor(s / 3600);
      const m = Math.floor((s % 3600) / 60);
      return h ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}:${String(s % 60).padStart(2, "0")}`;
    },
    bytes: (b: number) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`),
  };
};

/** What was last loaded, by its key and what it was asked with: coming back
 *  to a section shows it at once while it's asked again */
const kept = new Map<string, unknown>();

/** Loads with a call; errors and loading shown the same way everywhere.
 *  `name`: kept for the next visit */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[], name?: string) {
  const key = name ? `${name}|${JSON.stringify(deps)}` : null;
  const [state, setState] = useState<{ data?: T; error?: string; loading: boolean }>(() => ({
    loading: true,
    data: key ? (kept.get(key) as T | undefined) : undefined,
  }));
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    setState((s) => ({ data: key && kept.has(key) ? (kept.get(key) as T) : s.data, loading: true, error: undefined }));
    load()
      .then((data) => {
        if (key) kept.set(key, data);
        if (alive) setState({ data, loading: false });
      })
      .catch((e: unknown) => alive && setState({ error: e instanceof Error ? e.message : String(e), loading: false }));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, reload: () => setTick((n) => n + 1) };
}

/** How games went (BABEL's page and DÓNDE SE DEJA) */
export const useGameInfo = (lang: Lang, days: number) =>
  useLoad(
    async () => {
      const all = await perLanguage(lang, (l) => getGameInfo(l, days));
      return { babel: all.flatMap((x) => x.babel), games: all.flatMap((x) => x.games) };
    },
    [lang, days],
    "info",
  );

/** The days of the period picked (and the one before): domain/adminStats */
export const useDays = () => {
  const asked = daysToAsk(useFilters((s) => s.days));
  return useLoad(() => getAdminSummary(asked), [asked], "days");
};

export const DIFFICULTIES = ["kids", "easy", "medium", "hard"];
/** Easiest first (whatever else there is, last) */
export const byDifficulty = (a: string, b: string) => (DIFFICULTIES.indexOf(a) + 5) % 5 - (DIFFICULTIES.indexOf(b) + 5) % 5;

/** The game's own colours (index.scss: FÁCIL, ESTÁNDAR, DIFÍCIL, EXPERTO) */
export const DIFFICULTY_COLORS: Record<string, string> = {
  kids: "#1ae940",
  easy: "#1dffee",
  medium: "#ffcc1f",
  hard: "#f85091",
};

/** Each mode's colour, the one it has in the game (home.scss, .home-mode--*) */
export const MODE_COLORS: Record<string, string> = {
  arcade: "#ffcc1f",
  infinite: "#d97a45",
  babel: "#ff9d3d",
  daily: "#1ae940",
  fiesta: "#f85091",
  sprint: "#1dffee",
  relampago: "#b3d7fb",
};

/** Stacked in this order, the modes with alike colours (the two INFINITOs
 *  and BABEL) are never told apart by colour alone where they touch: every
 *  neighbour is far from the next, also for the colour-blind */
export const STACK_ORDER = ["daily", "fiesta", "arcade", "infinite", "sprint", "babel"] as const;
