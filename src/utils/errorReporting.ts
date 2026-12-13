import { supabase } from "../lib/supabase";
import { getDeviceId } from "./deviceId";

/**
 * Errors from players' browsers go to `client_errors` (RPC log_client_error,
 * migration 20261230120000_client_errors), read from the Supabase dashboard.
 * Production only, a few per page load and each message once.
 */

const MAX_PER_PAGE = 8;
const sent = new Set<string>();

// Noise we can't do anything about (browser quirks, extensions, aborted fetches)
const IGNORED = [
  /ResizeObserver loop/i,
  /^Script error\.?$/i,
  /AbortError/i,
  /The operation was aborted/i,
  /Load failed$/i,
  /Failed to fetch$/i,
  /NetworkError when attempting to fetch/i,
];

export type ClientErrorKind = "error" | "rejection" | "render" | "chunk";

function describe(error: unknown): { message: string; stack?: string } {
  if (error instanceof Error) return { message: `${error.name}: ${error.message}`, stack: error.stack };
  if (typeof error === "string") return { message: error };
  try {
    return { message: JSON.stringify(error) };
  } catch {
    return { message: String(error) };
  }
}

export function reportError(kind: ClientErrorKind, error: unknown, extraStack?: string) {
  if (!import.meta.env.PROD) return;
  const { message, stack } = describe(error);
  if (!message || IGNORED.some((re) => re.test(message))) return;
  if (sent.has(message) || sent.size >= MAX_PER_PAGE) return;
  sent.add(message);
  const fullStack = [stack, extraStack].filter(Boolean).join("\n--\n") || null;
  // Fire and forget: reporting must never break anything (nor report itself)
  void Promise.resolve(
    supabase.rpc("log_client_error", {
      p_kind: kind,
      p_message: message,
      p_stack: fullStack,
      p_url: location.pathname + location.search,
      p_build: __BUILD_ID__,
      p_user_agent: navigator.userAgent,
      p_device_id: getDeviceId(),
    }),
  ).catch(() => {});
}

/** A chunk that no longer exists (a deploy happened while the page was open) */
export function isChunkLoadError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error ?? "");
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported|Unable to preload CSS/i.test(
    msg,
  );
}

const RELOAD_KEY = "lexio-chunk-reload";

/**
 * Reload once to get the new build. False if it already reloaded for this
 * recently (then the error is real and shown / reported).
 */
export function reloadForNewBuild(): boolean {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
    if (Date.now() - last < 60_000) return false;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    // no sessionStorage: reload anyway (worst case, the user sees it again)
  }
  location.reload();
  return true;
}

let installed = false;

export function installErrorReporting() {
  if (installed) return;
  installed = true;

  window.addEventListener("error", (e) => {
    reportError("error", e.error ?? e.message);
  });
  window.addEventListener("unhandledrejection", (e) => {
    if (isChunkLoadError(e.reason) && reloadForNewBuild()) return;
    reportError("rejection", e.reason);
  });
  // Vite: a lazy screen's file is gone after a deploy (old page still open)
  window.addEventListener("vite:preloadError", (e) => {
    if (reloadForNewBuild()) {
      e.preventDefault();
      return;
    }
    reportError("chunk", (e as Event & { payload?: unknown }).payload);
  });
}
