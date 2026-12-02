/**
 * Clans (migration 20261202120000_clans): created by accounts, joined with a
 * 6-character code / link / QR, or after playing in one of their rooms.
 * A room is a clan's when its group name is one of the host's clans.
 */
import { supabase } from "../lib/supabase";

// Emblems: atoms/clanGlyphs (CLAN_EMBLEMS)

/** Colours of clans and of players' icons: the six strong ones, then the
 *  pastels (migration 20261214120000_user_icons) */
export const CLAN_COLORS = [
  "yellow",
  "cyan",
  "pink",
  "green",
  "orange",
  "lilac",
  "vanilla",
  "mint",
  "sky",
  "strawberry",
  "peach",
  "lavender",
] as const;
export type ClanColor = (typeof CLAN_COLORS)[number];

export interface ClanMember {
  user_id: string;
  name: string;
  role: "owner" | "member";
  joined_at: string;
}

export interface Clan {
  id: string;
  name: string;
  emblem: string;
  color: ClanColor;
  owner_id: string | null;
  is_member: boolean;
  is_owner: boolean;
  /** Invite code: only for members */
  code: string | null;
  members: ClanMember[];
}

/** Translated under clans.errors.* */
export type ClanErrorKey =
  | "nameInvalid"
  | "nameReserved"
  | "nameTaken"
  | "clanLimit"
  | "clanFull"
  | "notFound"
  | "noProfile"
  | "generic";

export class ClanError extends Error {
  constructor(public key: ClanErrorKey) {
    super(key);
  }
}

function toKey(message?: string | null): ClanErrorKey {
  const m = (message ?? "").toLowerCase();
  if (m.includes("name_taken")) return "nameTaken";
  if (m.includes("name_reserved")) return "nameReserved";
  if (m.includes("name_invalid")) return "nameInvalid";
  if (m.includes("clan_limit")) return "clanLimit";
  if (m.includes("clan_full")) return "clanFull";
  if (m.includes("clan_not_found")) return "notFound";
  if (m.includes("no_profile") || m.includes("not_authenticated")) return "noProfile";
  return "generic";
}

async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new ClanError(toKey(error.message));
  return data as T;
}

export const getMyClans = () => call<Clan[]>("get_my_clans");

export const createClan = (name: string, emblem: string, color: ClanColor) =>
  call<Clan>("create_clan", { p_name: name, p_emblem: emblem, p_color: color });

/** Preview before joining; null when the code doesn't exist */
export const getClanByCode = (code: string) =>
  call<Clan | null>("get_clan_by_code", { p_code: code });

export const joinClan = (code: string) => call<Clan>("join_clan", { p_code: code });

/** Played in this clan's room: join without a code */
export const joinClanFromRoom = (roomCode: string) =>
  call<Clan>("join_clan_from_room", { p_room_code: roomCode });

export const leaveClan = (clanId: string) => call<void>("leave_clan", { p_clan_id: clanId });

export const kickClanMember = (clanId: string, userId: string) =>
  call<Clan>("kick_clan_member", { p_clan_id: clanId, p_user_id: userId });

/** Owner: the clan passes to another member (the owner stays as a member) */
export const transferClan = (clanId: string, userId: string) =>
  call<Clan>("transfer_clan", { p_clan_id: clanId, p_user_id: userId });

export const regenClanCode = (clanId: string) =>
  call<Clan>("regen_clan_code", { p_clan_id: clanId });

/** Owner: the clan's emblem and colour */
export const updateClan = (clanId: string, emblem: string, color: ClanColor) =>
  call<Clan>("update_clan", { p_clan_id: clanId, p_emblem: emblem, p_color: color });

/** Link that opens the game on the clan's join screen */
export const clanInviteUrl = (code: string) =>
  `${window.location.origin}/?clan=${encodeURIComponent(code)}`;

/** Clan code from a link (…/?clan=ABC123) or a bare code */
export function clanCodeFrom(text: string): string | null {
  const value = text.trim();
  try {
    const c = new URL(value).searchParams.get("clan");
    if (c && /^[A-Z0-9]{6}$/i.test(c)) return c.toUpperCase();
  } catch {
    // not a URL
  }
  return /^[A-Z0-9]{6}$/i.test(value) ? value.toUpperCase() : null;
}
