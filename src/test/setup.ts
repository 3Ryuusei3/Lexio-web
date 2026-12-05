/**
 * Runs before every test file (vite.config → test.setupFiles).
 *
 * Some modules under test import the app's Supabase client on the way
 * (e.g. BABEL's controller → runScores / useAuthStore → lib/supabase), and
 * creating it builds the realtime client, which asks for a WebSocket. Node 22
 * has one; Node 20 doesn't, and the whole test file failed before running.
 * No test opens a connection, so a stand-in that refuses to connect is
 * enough, and the tests behave the same on both.
 */
if (typeof globalThis.WebSocket === "undefined") {
  class NoWebSocket {
    static readonly CONNECTING = 0;
    static readonly OPEN = 1;
    static readonly CLOSING = 2;
    static readonly CLOSED = 3;
    constructor() {
      throw new Error("Tests don't open WebSocket connections");
    }
  }
  globalThis.WebSocket = NoWebSocket as unknown as typeof WebSocket;
}

/**
 * Node has no localStorage / sessionStorage: the persisted stores (e.g.
 * useGameStore → woses-game-storage) warned on every change and filled the
 * output. An in-memory one per test run, only where they're missing.
 */
class MemoryStorage implements Storage {
  private items = new Map<string, string>();
  get length() {
    return this.items.size;
  }
  clear() {
    this.items.clear();
  }
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  key(index: number) {
    return [...this.items.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.items.delete(key);
  }
  setItem(key: string, value: string) {
    this.items.set(key, String(value));
  }
}
for (const name of ["localStorage", "sessionStorage"] as const) {
  if (typeof globalThis[name] === "undefined") {
    Object.defineProperty(globalThis, name, { value: new MemoryStorage(), configurable: true });
  }
}
