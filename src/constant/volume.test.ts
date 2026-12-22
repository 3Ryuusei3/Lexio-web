import { describe, expect, it } from "vitest";

import useGameStore from "../store/useGameStore";
import { musicVolume, VOLUME_HIGH, VOLUME_LOW, VOLUME_PHONE } from "./volume";

describe("music volume", () => {
  it("is silent when off, grows with the level and is untouched on phones", () => {
    expect(musicVolume(0)).toBe(0);
    expect(musicVolume(VOLUME_LOW)).toBeGreaterThan(VOLUME_LOW);
    expect(musicVolume(VOLUME_HIGH)).toBeGreaterThan(musicVolume(VOLUME_LOW));
    expect(musicVolume(VOLUME_PHONE)).toBe(VOLUME_PHONE);
  });
});

describe("saved volume from before v4", () => {
  const migrate = (volume: number, version: number) =>
    (useGameStore.persist.getOptions().migrate!({ volume }, version) as { volume: number }).volume;

  it("keeps the level the player chose, at its new loudness", () => {
    expect(migrate(0, 3)).toBe(0);
    expect(migrate(0.2, 3)).toBe(VOLUME_LOW);
    expect(migrate(0.4, 3)).toBe(VOLUME_HIGH);
  });

  it("leaves a volume already saved with v4 alone", () => {
    expect(migrate(VOLUME_HIGH, 4)).toBe(VOLUME_HIGH);
  });
});
