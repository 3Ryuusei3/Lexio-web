/**
 * "Cómo se juega" (ModeOnboarding): which modes the player has already been
 * shown. It opens on its own the first time a mode is entered (LEXIO: the
 * first time on the mode picker) and is saved as seen when it is finished
 * or skipped.
 *
 * Kept on the device (localStorage, with the old `woses-` prefix like every
 * other key) and, with an account, in the user's metadata, so it isn't
 * shown again on another device. Each mode has a version: when its rules
 * change a lot, raise it and the explanation shows once more.
 */
import { supabase } from "../lib/supabase";
import useAuthStore from "../store/useAuthStore";

export type HowtoMode = "lexio" | "arcade" | "infinite" | "babel" | "daily" | "fiesta" | "sprint";

export const HOWTO_VERSION: Record<HowtoMode, number> = {
  lexio: 1,
  arcade: 1,
  infinite: 1,
  babel: 1,
  daily: 2,
  fiesta: 1,
  sprint: 1,
};

const KEY = "woses-howto-seen";
type Seen = Partial<Record<HowtoMode, number>>;

function read(): Seen {
  try {
    const raw = localStorage.getItem(KEY);
    const v = raw ? JSON.parse(raw) : {};
    return v && typeof v === "object" ? (v as Seen) : {};
  } catch {
    return {};
  }
}

function write(seen: Seen) {
  try {
    localStorage.setItem(KEY, JSON.stringify(seen));
  } catch {
    // (private mode, full storage: it will show again, nothing breaks)
  }
}

export const isHowtoMode = (m: string): m is HowtoMode => m in HOWTO_VERSION;

export function hasSeenHowto(mode: HowtoMode): boolean {
  return (read()[mode] ?? 0) >= HOWTO_VERSION[mode];
}

export function markHowtoSeen(mode: HowtoMode) {
  const seen = { ...read(), [mode]: HOWTO_VERSION[mode] };
  write(seen);
  // With an account: also in its metadata (best effort, never awaited)
  if (useAuthStore.getState().user) {
    void supabase.auth.updateUser({ data: { howto_seen: seen } }).catch(() => undefined);
  }
}

const LATER_KEY = "woses-howto-later";

/** "AHORA NO" on the cover: it won't open by itself again (its button stays
 *  highlighted until it is seen) */
export function markHowtoLater(mode: HowtoMode) {
  try {
    const raw = localStorage.getItem(LATER_KEY);
    const list: string[] = raw ? JSON.parse(raw) : [];
    if (!list.includes(mode)) localStorage.setItem(LATER_KEY, JSON.stringify([...list, mode]));
  } catch {
    // (nothing breaks: it may offer itself again)
  }
}

export function isHowtoLater(mode: HowtoMode): boolean {
  try {
    const raw = localStorage.getItem(LATER_KEY);
    return raw ? (JSON.parse(raw) as string[]).includes(mode) : false;
  } catch {
    return false;
  }
}

/** It should open by itself: never seen nor put off */
export const shouldOfferHowto = (mode: HowtoMode) => !hasSeenHowto(mode) && !isHowtoLater(mode);

/** Its button stands out: never seen nor put off ("AHORA NO") */
export const highlightHowto = (mode: HowtoMode) => shouldOfferHowto(mode);

/** Came in through a room's link or QR: LEXIO's cover isn't offered this
 *  session (the room has its own "CÓMO JUGAR") */
let arrivedByLink = false;
export const markArrivedByLink = () => {
  arrivedByLink = true;
};
export const cameByLink = () => arrivedByLink;

/** Signed in: what another device already saw counts here too */
export function mergeRemoteHowto(remote: unknown) {
  if (!remote || typeof remote !== "object") return;
  const local = read();
  let changed = false;
  for (const [k, v] of Object.entries(remote as Record<string, unknown>)) {
    if (isHowtoMode(k) && typeof v === "number" && v > (local[k] ?? 0)) {
      local[k] = v;
      changed = true;
    }
  }
  if (changed) write(local);
}
