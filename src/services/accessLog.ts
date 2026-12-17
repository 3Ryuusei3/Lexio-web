/**
 * Security log (migration 20270102120000_data_and_security): once a day per
 * device and account, the server notes the IP and browser of the call
 * (access_log, kept 90 days). When the app opens and when an account signs
 * in. Without the migration (PGRST202) it stops trying.
 */
import { supabase } from "../lib/supabase";
import { getDeviceId } from "../utils/deviceId";

const KEY = "lexio-session-logged";
let off = false;

async function logSession(userId: string | null) {
  if (off) return;
  const mark = `${new Date().toISOString().slice(0, 10)}|${userId ?? ""}`;
  try {
    if (localStorage.getItem(KEY) === mark) return;
  } catch {
    /* (no storage: it's sent every time) */
  }
  const { error } = await supabase.rpc("log_session", { p_device_id: getDeviceId() });
  if (error) {
    if (error.code === "PGRST202") off = true;
    return;
  }
  try {
    localStorage.setItem(KEY, mark);
  } catch {
    /* ignore */
  }
}

let installed = false;
export function installAccessLog() {
  if (installed) return;
  installed = true;
  // (INITIAL_SESSION when it opens, SIGNED_IN when an account comes in)
  supabase.auth.onAuthStateChange((event, session) => {
    if (event !== "INITIAL_SESSION" && event !== "SIGNED_IN") return;
    const id = session?.user?.id ?? null;
    // (out of the auth callback: supabase-js warns about awaiting inside it)
    setTimeout(() => void logSession(id).catch(() => undefined), 0);
  });
}
