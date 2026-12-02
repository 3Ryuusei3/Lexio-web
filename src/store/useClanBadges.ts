/**
 * Clans' emblems in the rankings, by clan id: always the current one. Each
 * clan is asked for again once per session (an emblem changed elsewhere
 * shows up), and the clan's own owner sees a change at once (setClanBadge,
 * from the clan store). Rankings saved on the device keep the emblem they
 * had, only as what shows until this one is known.
 */
import { useEffect } from "react";
import { create } from "zustand";

import { supabase } from "../lib/supabase";

export type ClanBadge = { emblem: string; color: string; ink?: string };

const useClanBadgesStore = create<{ badges: Record<string, ClanBadge> }>(() => ({
  badges: {},
}));

// Asked this session (or on the way)
const asked = new Set<string>();

export function setClanBadge(id: string, badge: ClanBadge) {
  asked.add(id);
  useClanBadgesStore.setState((s) => ({ badges: { ...s.badges, [id]: badge } }));
}

/** The emblems of these clans (one request for the ones not asked for yet
 *  this session) */
export async function loadClanBadges(
  ids: (string | null | undefined)[],
): Promise<Map<string, ClanBadge>> {
  const missing = [...new Set(ids.filter((id): id is string => !!id))].filter(
    (id) => !asked.has(id),
  );
  if (missing.length > 0) {
    missing.forEach((id) => asked.add(id));
    const { data, error } = await supabase.from("clans").select("*").in("id", missing);
    if (error) missing.forEach((id) => asked.delete(id));
    const badges = { ...useClanBadgesStore.getState().badges };
    for (const c of (data ?? []) as ({ id: string } & ClanBadge)[]) {
      badges[c.id] = { emblem: c.emblem, color: c.color, ink: c.ink };
    }
    useClanBadgesStore.setState({ badges });
  }
  return new Map(Object.entries(useClanBadgesStore.getState().badges));
}

/** A clan's current emblem (fallback: the one saved with the ranking) */
export function useClanBadge(
  id: string | null | undefined,
  fallback?: ClanBadge,
): ClanBadge | undefined {
  const badge = useClanBadgesStore((s) => (id ? s.badges[id] : undefined));
  useEffect(() => {
    if (id) void loadClanBadges([id]);
  }, [id]);
  return badge ?? fallback;
}
