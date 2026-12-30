/**
 * The page's address, without a router: the game is one page ("/" on the
 * start screen, "/game" while playing, "/game?id=CODE" for a room) and
 * `/admin` is the only other one. Changing it never remounts the game.
 */
import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();

/** Goes to an address of the game (`replace`: without a step in the history) */
export function navigate(to: string, { replace = false }: { replace?: boolean } = {}) {
  if (replace) window.history.replaceState(null, "", to);
  else window.history.pushState(null, "", to);
  listeners.forEach((tell) => tell());
}

function listen(tell: () => void) {
  listeners.add(tell);
  window.addEventListener("popstate", tell);
  return () => {
    listeners.delete(tell);
    window.removeEventListener("popstate", tell);
  };
}

/** "/game", as it is now */
export const usePathname = () => useSyncExternalStore(listen, () => window.location.pathname);
/** "?id=CODE" (or "") */
export const useSearch = () => useSyncExternalStore(listen, () => window.location.search);
