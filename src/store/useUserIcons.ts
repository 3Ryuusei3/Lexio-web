/**
 * Other players' icons (rankings, friends, notices): asked for by account id,
 * a few at a time (every id asked for in the same moment goes in one
 * request). What was seen shows at once after a reload (localStorage) and is
 * asked for again once per session, so a changed icon shows up.
 */
import { useEffect } from "react";
import { create } from "zustand";

import { supabase } from "../lib/supabase";
import type { InkColor, UserColor } from "../services/clans";

export type UserIcon = { icon: string; color: UserColor; ink?: InkColor };

const STORAGE_KEY = "lexio-user-icons";
/** At most this many remembered (the most recent) */
const MAX_STORED = 400;

type Icons = Record<string, UserIcon | null>;

function readStored(): Icons {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    return raw && typeof raw === "object" ? (raw as Icons) : {};
  } catch {
    return {};
  }
}

function store(icons: Icons) {
  try {
    const entries = Object.entries(icons).filter(([, v]) => v);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(entries.slice(-MAX_STORED))));
  } catch {
    /* storage full / unavailable */
  }
}

const useUserIconsStore = create<{ icons: Icons }>(() => ({ icons: readStored() }));

/** Sets one (your own, after changing it) */
export function setUserIcon(id: string, icon: UserIcon | null) {
  const icons = { ...useUserIconsStore.getState().icons, [id]: icon };
  useUserIconsStore.setState({ icons });
  asked.add(id);
  store(icons);
}

// Asked this session (or on the way) / waiting for the next request
const asked = new Set<string>();
const queue = new Set<string>();
let timer: ReturnType<typeof setTimeout> | null = null;

async function flush() {
  timer = null;
  const ids = [...queue];
  queue.clear();
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .in("id", chunk);
    if (error) {
      // Try again another time (offline, or the server without icons yet)
      chunk.forEach((id) => asked.delete(id));
      continue;
    }
    const icons = { ...useUserIconsStore.getState().icons };
    for (const id of chunk) icons[id] = null;
    for (const row of (data ?? []) as {
      id: string;
      icon?: string | null;
      icon_color?: UserColor;
      icon_ink?: InkColor;
    }[]) {
      icons[row.id] = row.icon
        ? { icon: row.icon, color: row.icon_color ?? "yellow", ink: row.icon_ink ?? "ink" }
        : null;
    }
    useUserIconsStore.setState({ icons });
    store(icons);
  }
}

export function requestUserIcons(ids: (string | null | undefined)[]) {
  for (const id of ids) {
    if (!id || asked.has(id)) continue;
    asked.add(id);
    queue.add(id);
  }
  if (queue.size > 0 && !timer) timer = setTimeout(() => void flush(), 30);
}

/** The icon of an account (null: none, or not known yet) */
export function useUserIcon(id: string | null | undefined): UserIcon | null {
  const icon = useUserIconsStore((s) => (id ? s.icons[id] : undefined));
  useEffect(() => {
    if (id) requestUserIcons([id]);
  }, [id]);
  return icon ?? null;
}
