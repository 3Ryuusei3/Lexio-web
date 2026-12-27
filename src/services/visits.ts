/**
 * How many devices open the game and how many get to play (migration
 * 20270119120000_visits). Only totals leave the device: "one more today",
 * never who. No IP kept, no device id, no account; what has been counted is
 * remembered here, in localStorage. Said in public/privacidad.html: whatever
 * changes in what's sent has to change there too.
 *
 *   open    first time each day (new device or not, platform, way in)
 *   name    a new one has a name
 *   play    first game of the day, also in someone else's room
 *   return  a new one is back another day (added to its first day)
 *
 * Production only; not the admins (count_visit leaves out whoever is signed in
 * as one, migration 20270123120000_fiesta_games; here, any device where one
 * has been), the admin page, robots, nor browsers that ask not to
 * be tracked. Offline it waits for the next time.
 */
import { supabase } from "../lib/supabase";
import useGameStore from "../store/useGameStore";
import { isValidPlayerName } from "../utils";
import { madridDay } from "../utils/madridDay";
import { platform } from "./gameHistory";

const KEY = "lexio-visits";
/** (utils/deviceId: every device that had opened the game has one) */
const DEVICE_KEY = "lexio-device-id";
const MAX_WAITING = 20;
/** (services/admin: an admin's account is or has been in on this device) */
const ADMIN_KEY = "lexio-admin";

type Step = "open" | "name" | "play" | "return";
interface Origin {
  day: string;
  kind: "new" | "back";
  platform: string;
  entry: string;
}
interface Saved extends Origin {
  named?: boolean;
  played?: boolean;
  /** Its first day, until it's back */
  first?: Origin;
  waiting: (Origin & { step: Step })[];
}

const load = (): Saved | null => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Saved | null;
    return s && typeof s.day === "string" && Array.isArray(s.waiting) ? s : null;
  } catch {
    return null;
  }
};
/** Whether it could be kept: a device that can't remember isn't counted (each
 *  time it opened it would be a new one) */
const save = (s: Saved): boolean => {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
};

const entryOf = (search: string) => {
  const q = new URLSearchParams(search);
  return q.has("id") ? "room" : q.has("clan") ? "clan" : q.has("friend") ? "friend" : "direct";
};

let entry = "direct";
/** It had opened the game before visits were counted */
let known = false;
let off = false;
let sending = false;

const wait = (s: Saved, step: Step, of: Origin) => {
  const { day, kind, platform: p, entry: e } = of;
  s.waiting = [...s.waiting, { step, day, kind, platform: p, entry: e }].slice(-MAX_WAITING);
};

async function flush() {
  if (sending || off) return;
  sending = true;
  try {
    for (let s = load(); s?.waiting.length; s = load()) {
      const next = s.waiting[0];
      const { error } = await supabase.rpc("count_visit", {
        p_step: next.step,
        p_day: next.day,
        p_kind: next.kind,
        p_platform: next.platform,
        p_entry: next.entry,
      });
      if (error) {
        if (error.code === "PGRST202") off = true;
        return;
      }
      // (read again: something may have been added meanwhile)
      const now = load();
      if (!now || !save({ ...now, waiting: now.waiting.slice(1) })) return;
    }
  } catch {
    /* (no connection: next time) */
  } finally {
    sending = false;
  }
}

/** The day's visit, counted once */
function open(): Saved | null {
  const day = madridDay();
  const was = load();
  if (was?.day === day) return was;
  const s: Saved = {
    day,
    kind: was || known ? "back" : "new",
    platform: platform() ?? "desktop",
    entry,
    first: was?.first,
    waiting: was?.waiting ?? [],
  };
  wait(s, "open", s);
  if (s.kind === "new") s.first = { day, kind: "new", platform: s.platform, entry: s.entry };
  else if (s.first) {
    wait(s, "return", s.first);
    delete s.first;
  }
  return save(s) ? s : null;
}

const isAdmins = () => {
  try {
    return localStorage.getItem(ADMIN_KEY) !== null;
  } catch {
    return false;
  }
};

function note() {
  if (isAdmins()) return;
  const s = open();
  if (!s) return;
  const { mode, playerName } = useGameStore.getState();
  if (s.kind === "new" && !s.named && isValidPlayerName(playerName)) {
    s.named = true;
    wait(s, "name", s);
    save(s);
  }
  if (mode === "game" && !s.played) {
    s.played = true;
    wait(s, "play", s);
    save(s);
  }
  if (s.waiting.length) void flush();
}

const wantsOut = () => {
  const n = navigator as Navigator & { globalPrivacyControl?: boolean };
  return n.globalPrivacyControl === true || n.doNotTrack === "1";
};
const isRobot = () => navigator.webdriver || /bot|crawl|spider|headless|lighthouse/i.test(navigator.userAgent);

/** Before anything else that gives the device its id */
export function installVisits() {
  if (!import.meta.env.PROD || location.pathname.startsWith("/admin") || wantsOut() || isRobot()) return;
  startVisits(location.search);
}

/** (apart for the tests) */
export function startVisits(search: string) {
  entry = entryOf(search);
  try {
    known = localStorage.getItem(DEVICE_KEY) !== null;
  } catch {
    return;
  }
  note();
  useGameStore.subscribe((s, prev) => {
    if (s.mode !== prev.mode || s.playerName !== prev.playerName) note();
  });
  if (typeof document === "undefined") return;
  // (left open from one day to the next)
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") note();
  });
  window.addEventListener("online", note);
}
