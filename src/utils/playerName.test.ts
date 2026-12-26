import { describe, expect, it } from "vitest";

import { isValidPlayerName, playerNameKey, sanitizePlayerName } from ".";

describe("player names", () => {
  it("keep the Ñ, typed whole or as N + tilde, and lose the accents", () => {
    expect(sanitizePlayerName("peña")).toBe("PEÑA");
    expect(sanitizePlayerName("pen\u0303a")).toBe("PEÑA");
    expect(sanitizePlayerName("íñigo")).toBe("IÑIGO");
    expect(isValidPlayerName("PEÑA")).toBe(true);
    expect(isValidPlayerName("ÑOÑ")).toBe(true);
    expect(isValidPlayerName("PÉPE")).toBe(false);
  });
  it("count Ñ as N to tell names apart, like the database", () => {
    expect(playerNameKey("PEÑA!")).toBe(playerNameKey("PENA"));
  });
});
