/**
 * Notices, room invites and presence (migration 20261210120000_notifications).
 * Accounts only. A new notice pings the topic user:<id> (no content); the app
 * then asks for its notices again.
 */
import { supabase } from "../lib/supabase";
import type { ClanColor } from "./clans";

export type PresenceState = "online" | "playing" | "offline";

export interface Presence {
  state: PresenceState;
  /** Mode being played (state "playing") */
  mode: string | null;
  seen_at: string | null;
  /** Friends: the room they're in, if it can be joined */
  room?: string | null;
}

export type NoticeKind = "friend_request" | "friend_accepted" | "room_invite";

export interface Notice {
  id: number;
  kind: NoticeKind;
  actor_id: string | null;
  actor_name: string | null;
  room_code: string | null;
  game_mode: string | null;
  /** Invites: the room's language (missing before 20261222120000_english) */
  language?: "es" | "en" | null;
  /** Invited through this clan */
  clan: { id: string; name: string; emblem: string; color: ClanColor; ink?: string } | null;
  created_at: string;
  read: boolean;
  /** Invites: the room can still be joined */
  open: boolean | null;
  players: number | null;
}

export interface InviteTargets {
  friends: { user_id: string; name: string; presence: Presence; in_room: boolean }[];
  clans: {
    id: string;
    name: string;
    emblem: string;
    color: ClanColor;
    ink?: string;
    /** Members who'd get it (not you, not in the room, not playing) */
    available: number;
    members: number;
  }[];
}

async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

export const getNotifications = () => call<Notice[]>("get_notifications");
export const markNotificationsRead = () => call<void>("mark_notifications_read");
export const dismissNotification = (id: number) =>
  call<void>("dismiss_notification", { p_id: id });

export const getInviteTargets = (code: string) =>
  call<InviteTargets>("get_invite_targets", { p_code: code });

export const inviteToRoom = (code: string, users: string[], clans: string[]) =>
  call<{ sent: number; busy: string[] }>("invite_to_room", {
    p_code: code,
    p_users: users,
    p_clans: clans,
  });

export const heartbeat = (status: "online" | "playing", mode: string | null, room: string | null) =>
  call<void>("heartbeat", { p_status: status, p_mode: mode, p_room: room });
