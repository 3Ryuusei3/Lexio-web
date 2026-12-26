/**
 * The strip with the time and the battery (installed app) in the page's
 * colour up there (--page-top), so that the illustration goes on from it.
 * iOS 26 takes it from <html>'s background (index.scss, :root); before it,
 * and on Android, it comes from <meta name="theme-color">, set here.
 */
export function syncStatusBar() {
  const color = getComputedStyle(document.documentElement).getPropertyValue("--page-top").trim();
  const meta = document.querySelector('meta[name="theme-color"]');
  if (color && meta && meta.getAttribute("content") !== color) meta.setAttribute("content", color);
}
