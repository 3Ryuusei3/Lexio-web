/**
 * Friends (migration 20261209120000_friends): only between accounts. A
 * request by name (or a ?friend=NAME link); accepted, the two are friends.
 */
import { supabase } from "../lib/supabase";
import type { Presence } from "./notifications";

export type FriendStatus = "friend" | "incoming" | "outgoing";

export interface Friend {
  user_id: string;
  name: string;
  status: FriendStatus;
  /** Request sent / friends since */
  since: string;
  /** Friends only */
  presence?: Presence;
}

/** Translated under friends.errors.* */
export type FriendErrorKey = "notFound" | "self" | "limit" | "noProfile" | "generic";

export class FriendError extends Error {
  constructor(public key: FriendErrorKey) {
    super(key);
  }
}

function toKey(message?: string | null): FriendErrorKey {
  const m = (message ?? "").toLowerCase();
  if (m.includes("friend_not_found")) return "notFound";
  if (m.includes("friend_self")) return "self";
  if (m.includes("friend_limit")) return "limit";
  if (m.includes("no_profile") || m.includes("not_authenticated")) return "noProfile";
  return "generic";
}

export const friendErrorKey = (e: unknown): FriendErrorKey =>
  e instanceof FriendError ? e.key : "generic";

async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new FriendError(toKey(error.message));
  return data as T;
}

export const getFriends = () => call<Friend[]>("get_friends");

/** By name; if they had asked you first, you're friends straight away */
export const requestFriend = (name: string) => call<Friend>("request_friend", { p_name: name });

/** A request you got: accepted (the friend) or rejected (null) */
export const respondFriend = (userId: string, accept: boolean) =>
  call<Friend | null>("respond_friend", { p_user: userId, p_accept: accept });

/** Unfriend, cancel a request you sent or reject one you got */
export const removeFriend = (userId: string) => call<void>("remove_friend", { p_user: userId });

/** Link that opens the game asking to add this player */
export const friendInviteUrl = (name: string) =>
  `${window.location.origin}/?friend=${encodeURIComponent(name)}`;
