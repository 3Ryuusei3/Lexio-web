import { useTranslation } from "react-i18next";

import type { HistoryGame } from "../services/gameHistory";

/** Dates, times and how far a game got, as HISTORIAL (and the admin panel)
 *  show them */
export const useHistoryDate = () => {
  const { i18n } = useTranslation();
  return (iso: string) => {
    const d = new Date(iso);
    const sameYear = d.getFullYear() === new Date().getFullYear();
    return new Intl.DateTimeFormat(i18n.language, {
      day: "numeric",
      month: "short",
      ...(sameYear ? {} : { year: "numeric" }),
      hour: "2-digit",
      minute: "2-digit",
    })
      .format(d)
      .toUpperCase();
  };
};

export const formatDuration = (ms?: number) => {
  if (!ms || ms < 0) return null;
  const s = Math.round(ms / 1000);
  const m = Math.floor(s / 60);
  return m >= 60
    ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`
    : `${m}:${String(s % 60).padStart(2, "0")}`;
};

/** How far it got: level, floor or rounds (and the place, in a room) */
export function useHistoryReach() {
  const { t } = useTranslation();
  return (g: HistoryGame) => {
    if (g.my_place != null) return t("history.place", { place: g.my_place, n: g.players });
    if (g.mode === "babel") return g.won ? t("history.won") : t("history.floor", { n: g.level });
    if (g.mode === "daily" || g.mode === "fiesta") return null;
    return t("history.level", { n: g.level });
  };
}

