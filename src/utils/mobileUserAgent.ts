const MOBILE_UA = /Android|webOS|iPhone|iPod|BlackBerry|IEMobile|Opera Mini|Mobile\b|CriOS|Silk\b/i;
/** What a phone says it is with "desktop site" on: a Mac (iPhone) or a Linux
 *  computer (Android) */
const DESKTOP_SITE_UA = /Macintosh|X11; Linux/;
/** The short side of the biggest phones' screen; the smallest tablets have
 *  more (px) */
const PHONE_MAX_PX = 600;

const shortSide = () => Math.min(window.screen.width, window.screen.height);

/**
 * A phone whose browser asks for the "desktop site": it says it is a
 * computer, but it has a touch screen the size of a phone's (the screen's
 * size doesn't change with it). No Mac or PC is that small; an iPad, which
 * also says it is a Mac, is bigger.
 */
export function isDesktopSitePhone(): boolean {
  if (typeof navigator === "undefined" || typeof window === "undefined" || !window.screen) return false;
  const ua = navigator.userAgent || "";
  if (MOBILE_UA.test(ua) || !DESKTOP_SITE_UA.test(ua)) return false;
  return navigator.maxTouchPoints > 1 && shortSide() > 0 && shortSide() <= PHONE_MAX_PX;
}

export function isMobileUserAgent(): boolean {
  if (typeof navigator === "undefined") return false;
  return MOBILE_UA.test(navigator.userAgent || "") || isDesktopSitePhone();
}

/**
 * Android's "desktop site" also lays the page out 980 px wide on a screen of
 * some 400 and shows it shrunk: how many times wider it is (1: as always).
 * The phone layout grows by it (html.mobile's font-size), so it looks the
 * same size as without it.
 */
export function desktopSiteZoom(): number {
  if (!isDesktopSitePhone()) return 1;
  const width = document.documentElement.clientWidth;
  const height = window.innerHeight;
  const { width: w, height: h } = window.screen;
  const across = width > height ? Math.max(w, h) : Math.min(w, h);
  const zoom = width / across;
  return zoom > 1.1 ? zoom : 1;
}

/** Keeps `--site-zoom` on the page (nothing on any other device) */
export function installDesktopSiteZoom() {
  if (!isDesktopSitePhone()) return;
  const apply = () =>
    document.documentElement.style.setProperty("--site-zoom", desktopSiteZoom().toFixed(3));
  apply();
  window.addEventListener("resize", apply);
}
