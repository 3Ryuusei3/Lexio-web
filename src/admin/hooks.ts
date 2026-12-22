/** The admin page's helpers: number and date formats, loading a call */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

export const useFmt = () => {
  const { i18n } = useTranslation();
  const lang = i18n.language;
  return {
    n: (v: number | null | undefined, digits = 0) =>
      v == null || Number.isNaN(v)
        ? "–"
        : v.toLocaleString(lang, { maximumFractionDigits: digits, minimumFractionDigits: 0 }),
    pct: (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "–"),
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

/** Loads with a call; errors and loading shown the same way everywhere */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: undefined }));
    load()
      .then((data) => alive && setState({ data, loading: false }))
      .catch((e: unknown) => alive && setState({ error: e instanceof Error ? e.message : String(e), loading: false }));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, reload: () => setTick((n) => n + 1) };
}

export const MODE_COLORS: Record<string, string> = {
  arcade: "#fcc419",
  infinite: "#b197fc",
  babel: "#4dabf7",
  daily: "#51cf66",
  fiesta: "#f06595",
  sprint: "#3bc9db",
  relampago: "#ff922b",
};
