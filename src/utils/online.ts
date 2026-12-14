/**
 * Whether the device has a network connection, as the browser says
 * (`navigator.onLine`: false means surely offline; true may still be a
 * network that doesn't reach anything, which the calls themselves find out).
 */
import { useSyncExternalStore } from "react";

export const isOnline = () => typeof navigator === "undefined" || navigator.onLine !== false;

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** Re-renders when the connection comes or goes */
export const useOnline = () => useSyncExternalStore(subscribe, isOnline, () => true);

/** A call that failed because the server couldn't be reached (no network,
 *  a network that doesn't reach anything), not because the server said no */
export function isNetworkError(error: unknown): boolean {
  if (!error) return false;
  if (!isOnline()) return true;
  const e = error as { code?: string; message?: string; name?: string };
  // (supabase-js turns a failed fetch into an error without a code; the
  // message is the browser's: Chrome "Failed to fetch", Safari "Load
  // failed", Firefox "NetworkError…")
  if (e.code) return false;
  return /failed to fetch|load failed|networkerror|network request failed|fetch failed/i.test(
    `${e.name ?? ""} ${e.message ?? ""}`,
  );
}
