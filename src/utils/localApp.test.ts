import { describe, expect, it } from "vitest";
import { isLocalApp } from "./localApp";

describe("the app on the computer it's written on", () => {
  it("never takes the published web for it", () => {
    expect(isLocalApp(false, "production", "https:")).toBe(false);
  });
  it("is the dev server, and a build opened without https", () => {
    expect(isLocalApp(true, "development", "http:")).toBe(true);
    expect(isLocalApp(true, "development", "https:")).toBe(true);
    expect(isLocalApp(false, "production", "http:")).toBe(true);
  });
  it("leaves the tests alone", () => {
    expect(isLocalApp(true, "test", "http:")).toBe(false);
  });
});
