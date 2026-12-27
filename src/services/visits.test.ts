import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn<(...args: unknown[]) => Promise<{ error: { code?: string } | null }>>(async () => ({ error: null }));
vi.mock("../lib/supabase", () => ({
  supabase: { rpc: (...a: unknown[]) => rpc(...a), auth: { onAuthStateChange: () => undefined } },
}));

const sent = () => rpc.mock.calls.map((c) => c[1] as Record<string, string>).map((a) => `${a.p_step} ${a.p_day} ${a.p_kind} ${a.p_entry}`);

/** The page opens: everything loaded again, the device's storage kept */
async function openPage(search = "") {
  vi.resetModules();
  const store = (await import("../store/useGameStore")).default;
  store.setState({ mode: "start", playerName: "" });
  (await import("./visits")).startVisits(search);
  await vi.advanceTimersByTimeAsync(10);
  return store;
}

describe("visits", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-25T10:00:00Z"));
    localStorage.clear();
    rpc.mockReset().mockResolvedValue({ error: null });
  });
  afterEach(() => vi.useRealTimers());

  it("a new device: opens, picks a name and plays, each once a day", async () => {
    const store = await openPage("?id=ABCDEF");
    store.setState({ playerName: "ANA" });
    store.setState({ mode: "game" });
    store.setState({ mode: "lobby" });
    store.setState({ mode: "game" });
    await vi.advanceTimersByTimeAsync(10);
    await openPage();
    expect(sent()).toEqual(["open 2026-12-25 new room", "name 2026-12-25 new room", "play 2026-12-25 new room"]);
  });

  it("back another day: a visit, and one more for the day it first came, only once", async () => {
    await openPage("?clan=X");
    vi.setSystemTime(new Date("2026-12-27T10:00:00Z"));
    await openPage();
    vi.setSystemTime(new Date("2026-12-28T10:00:00Z"));
    await openPage();
    expect(sent()).toEqual([
      "open 2026-12-25 new clan",
      "open 2026-12-27 back direct",
      "return 2026-12-25 new clan",
      "open 2026-12-28 back direct",
    ]);
  });

  // (asked for by the user: they aren't people who come in and don't play)
  it("a device with an admin's account isn't counted", async () => {
    localStorage.setItem("lexio-admin", "some-user");
    const store = await openPage();
    store.setState({ playerName: "ANA", mode: "game" });
    await vi.advanceTimersByTimeAsync(10);
    expect(sent()).toEqual([]);
  });

  it("who already played before this isn't new", async () => {
    localStorage.setItem("lexio-device-id", "abc");
    const store = await openPage();
    store.setState({ playerName: "ANA" });
    await vi.advanceTimersByTimeAsync(10);
    expect(sent()).toEqual(["open 2026-12-25 back direct"]);
  });

  it("nothing that tells who it is leaves the device", async () => {
    localStorage.setItem("lexio-device-id", "secret-id");
    const store = await openPage("?id=ABCDEF");
    store.setState({ playerName: "ANA", mode: "game" });
    await vi.advanceTimersByTimeAsync(10);
    for (const [fn, args] of rpc.mock.calls) {
      expect(fn).toBe("count_visit");
      expect(Object.keys(args as object).sort()).toEqual(["p_day", "p_entry", "p_kind", "p_platform", "p_step"]);
      expect(JSON.stringify(args)).not.toMatch(/secret|ANA|ABCDEF/);
    }
  });

  it("offline it waits, with its day", async () => {
    rpc.mockRejectedValueOnce(new Error("Failed to fetch"));
    await openPage();
    vi.setSystemTime(new Date("2026-12-26T10:00:00Z"));
    rpc.mockClear();
    await openPage();
    expect(sent()).toEqual(["open 2026-12-25 new direct", "open 2026-12-26 back direct", "return 2026-12-25 new direct"]);
  });
});
