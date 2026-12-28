import { afterEach, describe, expect, it, vi } from "vitest";

import { desktopSiteZoom, isDesktopSitePhone, isMobileUserAgent } from "./mobileUserAgent";

const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15";
const LINUX = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36";
const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile/15E148 Safari/604.1";

const device = (userAgent: string, maxTouchPoints: number, screen: [number, number], page = screen) => {
  vi.stubGlobal("navigator", { userAgent, maxTouchPoints });
  vi.stubGlobal("window", { screen: { width: screen[0], height: screen[1] }, innerHeight: page[1] });
  vi.stubGlobal("document", { documentElement: { clientWidth: page[0] } });
};

afterEach(() => vi.unstubAllGlobals());

describe("isMobileUserAgent", () => {
  it("knows a phone, with the desktop site on too", () => {
    device(IPHONE, 5, [390, 844]);
    expect(isMobileUserAgent()).toBe(true);
    expect(isDesktopSitePhone()).toBe(false);
    device(MAC, 5, [390, 844]);
    expect(isMobileUserAgent()).toBe(true);
    device(LINUX, 5, [412, 915]);
    expect(isMobileUserAgent()).toBe(true);
    device(LINUX, 5, [915, 412]);
    expect(isMobileUserAgent()).toBe(true);
  });

  it("leaves computers and iPads as they are", () => {
    device(MAC, 0, [1440, 900]);
    expect(isMobileUserAgent()).toBe(false);
    device(LINUX, 10, [1366, 768]);
    expect(isMobileUserAgent()).toBe(false);
    // (a touch laptop at 200 %)
    device(WINDOWS, 10, [960, 540]);
    expect(isMobileUserAgent()).toBe(false);
    device(MAC, 5, [744, 1133]);
    expect(isMobileUserAgent()).toBe(false);
  });
});

describe("desktopSiteZoom", () => {
  it("is how many times wider than the screen the page is", () => {
    device(LINUX, 5, [412, 915], [980, 1800]);
    expect(desktopSiteZoom()).toBeCloseTo(980 / 412);
    device(MAC, 5, [390, 844], [390, 664]);
    expect(desktopSiteZoom()).toBe(1);
    device(MAC, 0, [1440, 900], [1440, 800]);
    expect(desktopSiteZoom()).toBe(1);
  });
});
