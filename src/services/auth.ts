/**
 * Accounts (Supabase Auth): username + password, or Google.
 *
 * Username accounts sign up with an internal address (never written to, no
 * email is ever sent) because Supabase passwords need an email. The username
 * itself lives in `profiles` / `names` (migration 20261201120000_accounts).
 */
import type { User } from "@supabase/supabase-js";

import { supabase } from "../lib/supabase";
import type { InkColor, UserColor } from "./clans";
import { getDeviceId } from "../utils/deviceId";

/** Also in the SQL function login_email_for */
export const INTERNAL_EMAIL_DOMAIN = "usuarios.lexio.invalid";

export type NameStatus = "invalid" | "reserved" | "taken" | "mine" | "free";

export interface Profile {
  id: string;
  name: string;
  created_at: string;
  name_changed_at: string | null;
  /** Its icon (a clan emblem's drawing, on a square tile); null: the initial */
  icon?: string | null;
  icon_color?: UserColor;
  /** The drawing's colour ("ink": the usual dark) */
  icon_ink?: InkColor;
  /** Its interface's language (null: not saved yet; missing before its
   *  migration) */
  language?: "es" | "en" | null;
  /** Its words' language (null: the interface's) */
  word_language?: "es" | "en" | null;
}

/** Error keys, translated under auth.errors.* */
export type AuthErrorKey =
  | "nameInvalid"
  | "nameReserved"
  | "nameTaken"
  | "nameCooldown"
  | "noAccount"
  | "googleAccount"
  | "wrongPassword"
  /** Signing in: the name or the password is wrong (never which: names
   *  can't be told apart from here) */
  | "badCredentials"
  | "weakPassword"
  | "rateLimit"
  | "googleInUse"
  | "generic";

export class AuthError extends Error {
  constructor(public key: AuthErrorKey) {
    super(key);
  }
}

const randomId = () => {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(36).padStart(2, "0"))
    .join("")
    .slice(0, 12);
};

const internalEmail = () => `u_${randomId()}@${INTERNAL_EMAIL_DOMAIN}`;

export const isInternalEmail = (email?: string | null) =>
  !!email && email.endsWith(`@${INTERNAL_EMAIL_DOMAIN}`);

/** Server error message -> key */
function toKey(message?: string | null, code?: string | null): AuthErrorKey {
  const m = `${code ?? ""} ${message ?? ""}`.toLowerCase();
  if (m.includes("name_taken")) return "nameTaken";
  if (m.includes("name_reserved")) return "nameReserved";
  if (m.includes("name_invalid")) return "nameInvalid";
  if (m.includes("name_cooldown")) return "nameCooldown";
  if (m.includes("invalid_credentials") || m.includes("invalid login"))
    return "wrongPassword";
  if (m.includes("weak_password") || m.includes("password should"))
    return "weakPassword";
  if (m.includes("rate limit") || m.includes("over_request_rate_limit"))
    return "rateLimit";
  if (m.includes("identity_already_exists") || m.includes("already linked"))
    return "googleInUse";
  return "generic";
}

/** Free / taken… for the name field (null if the check couldn't be done) */
export async function getNameStatus(name: string): Promise<NameStatus | null> {
  const { data, error } = await supabase.rpc("name_status", { p_name: name });
  if (error) return null;
  return data as NameStatus;
}

// Last profile seen on this device: the app opens signed in and with its name
// even offline or before the server answers (installed app / PWA)
const PROFILE_CACHE_KEY = "lexio-profile";

export function readCachedProfile(userId: string): Profile | null {
  try {
    const p = JSON.parse(localStorage.getItem(PROFILE_CACHE_KEY) ?? "null");
    return p && p.id === userId ? (p as Profile) : null;
  } catch {
    return null;
  }
}

export function cacheProfile(profile: Profile | null) {
  try {
    if (profile) localStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(profile));
    else localStorage.removeItem(PROFILE_CACHE_KEY);
  } catch {
    /* private mode: no cache */
  }
}

/**
 * The account's profile. `failed`: the server couldn't be asked (offline),
 * which is not the same as "no profile yet".
 */
export async function fetchProfile(
  userId: string,
): Promise<{ profile: Profile | null; failed: boolean }> {
  // Every column (the icon's come with its migrations; without them, the rest)
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();
  if (error) return { profile: null, failed: true };
  return { profile: (data as Profile | null) ?? null, failed: false };
}

/** Picks or changes the signed-in account's name */
export async function claimName(name: string): Promise<Profile> {
  const { data, error } = await supabase.rpc("claim_profile_name", {
    p_name: name,
  });
  if (error) throw new AuthError(toKey(error.message, error.code));
  return data as Profile;
}

/** Changes the account's icon (null: back to the initial) */
export async function setProfileIcon(
  icon: string | null,
  color: UserColor,
  ink: InkColor = "ink",
): Promise<Profile> {
  // (the drawing's colour only when it isn't the usual one: works the same
  // on a server without its migration)
  const { data, error } = await supabase.rpc("set_profile_icon", {
    p_icon: icon,
    p_color: color,
    ...(ink === "ink" ? {} : { p_ink: ink }),
  });
  if (error) throw new AuthError(toKey(error.message, error.code));
  return data as Profile;
}

/** Saves the account's languages: the interface's and the words' (null: the
 *  interface's). 20261222120000_english; without it, nothing */
export async function setProfileLanguage(
  language: "es" | "en",
  wordLanguage: "es" | "en" | null,
): Promise<void> {
  const { error } = await supabase.rpc("set_profile_language", {
    p_language: language,
    p_word_language: wordLanguage,
  });
  if (error) throw new AuthError(toKey(error.message, error.code));
}

/** Guest games of this device with the account's name become its own */
export async function claimDeviceScores(): Promise<number> {
  const deviceId = getDeviceId();
  if (!deviceId) return 0;
  const { data, error } = await supabase.rpc("claim_device_scores", {
    p_device_id: deviceId,
  });
  return error ? 0 : ((data as number) ?? 0);
}

/**
 * New username + password account. The name is checked first; if someone
 * takes it in between, the account exists without a name and the app asks
 * for another one (status "needsName").
 */
export async function signUpWithUsername(
  name: string,
  password: string,
): Promise<Profile> {
  const status = await getNameStatus(name);
  if (status === "taken") throw new AuthError("nameTaken");
  if (status === "reserved") throw new AuthError("nameReserved");
  if (status === "invalid") throw new AuthError("nameInvalid");

  const { error } = await supabase.auth.signUp({
    email: internalEmail(),
    password,
  });
  if (error) throw new AuthError(toKey(error.message, error.code));
  return claimName(name);
}

export async function signInWithUsername(name: string, password: string) {
  const { data: email, error } = await supabase.rpc("login_email_for", {
    p_name: name,
  });
  if (error) throw new AuthError("generic");
  // No such name, a Google account, or a wrong password: one same answer
  // (it doesn't tell whether the name exists)
  if (!email) throw new AuthError("badCredentials");
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: email as string,
    password,
  });
  if (signInError) {
    const key = toKey(signInError.message, signInError.code);
    throw new AuthError(key === "wrongPassword" ? "badCredentials" : key);
  }
}

const redirectTo = () => `${window.location.origin}/`;

/**
 * Coming back from Google with an error (e.g. linking a Google account that
 * already belongs to another player): its key, and the address cleaned.
 */
export function takeOAuthReturnError(): AuthErrorKey | null {
  const { hash, search, pathname } = window.location;
  const params = new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : "");
  const query = new URLSearchParams(search);
  const code = params.get("error_code") ?? query.get("error_code");
  const description =
    params.get("error_description") ?? query.get("error_description");
  if (!code && !description) return null;
  for (const k of ["error", "error_code", "error_description"]) query.delete(k);
  const rest = query.toString();
  window.history.replaceState(null, "", `${pathname}${rest ? `?${rest}` : ""}`);
  return toKey(description, code);
}

/** Leaves the app for Google; the session arrives on the way back */
export async function signInWithGoogle() {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: redirectTo() },
  });
  if (error) throw new AuthError(toKey(error.message, error.code));
}

/** Adds Google to the signed-in account (way to recover it) */
export async function linkGoogle() {
  const { error } = await supabase.auth.linkIdentity({
    provider: "google",
    options: { redirectTo: redirectTo() },
  });
  if (error) throw new AuthError(toKey(error.message, error.code));
}

export const hasGoogle = (user: User | null) =>
  !!user?.identities?.some((i) => i.provider === "google");

export const hasPassword = (user: User | null) => isInternalEmail(user?.email);

export async function signOut() {
  await supabase.auth.signOut();
}

export async function deleteAccount() {
  const { error } = await supabase.rpc("delete_my_account");
  if (error) throw new AuthError("generic");
  await supabase.auth.signOut();
}
